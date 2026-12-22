package io.supportops;

import static io.supportops.Domain.*;
import jakarta.servlet.http.HttpServletRequest;
import java.util.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.core.env.Environment;
import org.springframework.http.*;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;

@RestController
class Inbound {
    record Subscription(String project,String service,String kind,String environment,String key){}
    record Signal(String title,String status,String detail,boolean critical,boolean resolved){}
    final Store store;
    final Integrations integrations;
    final Workflow workflow;
    final Map<String,Subscription> subscriptions=new HashMap<>();

    Inbound(Store store,Integrations integrations,Workflow workflow,Environment env){
        this.store=store;this.integrations=integrations;this.workflow=workflow;
        if(!integrations.demo){
            var config=store.json.readTree(env.getProperty("SUPPORT_EVENT_KEYS","{}"));
            for(String name:config.propertyNames()){
                Subscription s=store.json.treeToValue(config.get(name),Subscription.class);
                if(!name.matches("[a-z0-9-]{1,48}") || s.key()==null || s.key().length()<32 ||
                        !ENVIRONMENTS.contains(s.environment()))throw new IllegalArgumentException("Invalid inbound event configuration");
                subscriptions.put(name,s);
            }
        }
    }
    static byte[] bytes(String input){return input.getBytes(StandardCharsets.UTF_8);}
    static String signature(String key,byte[] body) throws Exception {
        Mac mac=Mac.getInstance("HmacSHA256");mac.init(new SecretKeySpec(bytes(key),"HmacSHA256"));
        return "sha256="+HexFormat.of().formatHex(mac.doFinal(body));
    }
    static boolean same(String expected,String actual){
        return actual!=null && MessageDigest.isEqual(bytes(expected),bytes(actual));
    }
    static Signal parse(String kind,JsonNode body){
        return switch(kind){
            case "aws" -> {
                var d=body.path("detail");String state=d.path("state").path("value").asString("");
                require(Set.of("ALARM","OK").contains(state),"Expected CloudWatch alarm state.");
                yield new Signal(d.path("alarmName").asString(""),state,d.path("state").path("reason").asString(""),false,state.equals("OK"));
            }
            case "azure" -> {
                var d=body.path("data").path("essentials");String state=d.path("monitorCondition").asString("");
                require(Set.of("Fired","Resolved").contains(state),"Expected Azure common alert schema.");
                yield new Signal(d.path("alertRule").asString(""),state,d.path("description").asString(""),
                    d.path("severity").asString("").equals("Sev0"),state.equals("Resolved"));
            }
            case "gcp" -> {
                var d=body.path("incident");String state=d.path("state").asString("");
                require(Set.of("open","closed").contains(state),"Expected Monitoring incident.");
                yield new Signal(d.path("policy_name").asString(""),state,d.path("summary").asString(""),false,state.equals("closed"));
            }
            case "alertmanager" -> {
                var d=body.path("commonLabels");String state=body.path("status").asString("");
                require(Set.of("firing","resolved").contains(state),"Expected Alertmanager group.");
                yield new Signal(d.path("alertname").asString(""),state,body.path("commonAnnotations").path("summary").asString(""),
                    d.path("severity").asString("").equalsIgnoreCase("critical"),state.equals("resolved"));
            }
            default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Unknown inbound source");
        };
    }
    @PostMapping("/api/inbound/{endpoint}")
    @ResponseStatus(HttpStatus.ACCEPTED)
    void receive(@PathVariable String endpoint,HttpServletRequest request) throws Exception {
        var sub=subscriptions.get(endpoint);
        allow(sub!=null && !integrations.demo);
        boolean git=sub.kind().equals("github");
        if(!git)allow(same("Bearer "+sub.key(),request.getHeader("Authorization")));
        byte[] body=request.getInputStream().readNBytes(512001);
        if(body.length>512000)throw new ResponseStatusException(HttpStatus.valueOf(413));
        if(git)allow(same(signature(sub.key(),body),request.getHeader("X-Hub-Signature-256")));
        String fingerprint=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(body));
        JsonNode payload;
        try{payload=store.json.readTree(body);}catch(Exception e){throw new ResponseStatusException(HttpStatus.BAD_REQUEST);}
        String delivery=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes(endpoint+fingerprint)));
        store.edit(sub.project(),p->{
            Service s=p.service(sub.service());
            if(store.db.queryForObject("select count(*) from deliveries where project=? and delivery=?",Integer.class,p.id,delivery)>0)return;
            store.db.update("insert into deliveries(project,delivery,observed) values(?,?,?)",p.id,delivery,now());
            if(git){
                allow(integrations.permitted(p.id,s.repo)&&s.repo.equals(payload.path("repository").path("full_name").asString("")));
                if(("refs/heads/"+s.branch).equals(payload.path("ref").asString(""))){
                    s.syncStatus="Refresh pending";s.syncedAt=0;
                    store.audit(p.id,0,"github","Push received",s.repo+" / "+s.branch);
                }
                return;
            }
            Signal alert=parse(sub.kind(),payload);
            String title=clip(field(alert.title(),500),140);
            String detail=clip(clean(sub.kind()+" / "+alert.status()+" / "+alert.detail()),1100);
            s.alert=detail;s.alertAt=now();
            var existing=p.tickets.stream().filter(t->t.service.equals(s.name)&&t.environment.equals(sub.environment())
                &&t.title.equals(title)&&!t.has("Closed","Linked")).findFirst();
            if(existing.isPresent()){
                Ticket t=existing.get();t.notes.add(new Note(sub.kind(),detail,now()));t.updatedAt=now();
                if(!alert.resolved()&&alert.critical()&&!t.urgent()){
                    t.priority="P1";t.dueAt=Math.min(t.dueAt,now()+minutes(30));
                    if(!t.has("Deploying","Rolling back","DEV testing","Human investigating"))
                        workflow.handoff(p,t,"Critical monitoring signal");
                }
            } else if(!alert.resolved()){
                workflow.open(p,new Actor("monitor-"+endpoint,"SUPPORT"),new Workflow.Intake(title,detail,s.name,sub.environment(),alert.critical()?"P1":"P2"));
            }
            store.audit(p.id,existing.map(t->t.id).orElse(0),sub.kind(),"Monitoring "+alert.status(),title);
        });
    }
    @Scheduled(fixedDelay=10000,initialDelay=10000)
    void refresh(){
        if(subscriptions.isEmpty())return;
        for(String id:store.ids())for(Service s:store.get(id,false).services)
            if(s.syncStatus.equals("Refresh pending"))integrations.sync(id,s.name);
    }
}
