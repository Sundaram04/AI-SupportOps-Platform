package io.supportops;

import static io.supportops.Domain.*;
import java.util.*;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.security.core.Authentication;

@RestController
@RequestMapping("/api/projects")
class Api {
    final Store store;
    final Workflow workflow;
    final SecurityConfig accounts;
    final Integrations integrations;
    final Knowledge knowledge;
    Api(Store store,Workflow workflow,SecurityConfig accounts,Integrations integrations,Knowledge knowledge){
        this.store=store;this.workflow=workflow;this.accounts=accounts;this.integrations=integrations;this.knowledge=knowledge;
    }
    Actor actor(Authentication auth){return new Actor(auth.getName(),accounts.roles.get(auth.getName()));}
    @ExceptionHandler(ResponseStatusException.class)
    ResponseEntity<?> problem(ResponseStatusException e){return ResponseEntity.status(e.getStatusCode()).body(Map.of("message",Objects.toString(e.getReason(),"Request denied")));}
    @GetMapping
    List<Map<String,String>> projects(Authentication auth){
        Actor a=actor(auth);
        return store.ids().stream().map(id->store.get(id,false)).filter(a::manages)
            .map(p->Map.of("name",p.name,"id",p.id)).toList();
    }
    record NewProject(String name){}
    @PostMapping
    Map<String,String> create(Authentication auth,@RequestBody NewProject request){
        Actor a=actor(auth);allow(a.is("ADMIN"));Project p=new Project();p.id=UUID.randomUUID().toString().substring(0,12);
        p.name=field(request.name(),80);p.members.add(a.name());
        if(integrations.demo)p.members.addAll(accounts.roles.keySet());
        store.create(p,a.name());return Map.of("id",p.id);
    }
    @GetMapping("/{id}")
    Map<String,Object> view(Authentication auth,@PathVariable String id){
        Actor a=actor(auth);Project p=store.get(id,false);allow(a.manages(p));
        p.tickets.removeIf(t->!Workflow.canRead(t,a));
        p.lessons.removeIf(l->p.tickets.stream().noneMatch(t->t.id==l.ticket));
        if(a.is("REQUESTER")){
            p.members.clear();p.lessons.clear();
            for(Service s:p.services){s.repo="";s.signal="";s.alert="";s.revision="";s.channel="";s.backupChannel="";}
            for(Ticket t:p.tickets){
                t.evidence="Source details are available to your support engineer.";
                t.attempts.forEach(x->{x.diff="";x.digest="";});
                t.runs.forEach(r->{r.artifact="";r.detail="";});
            }
        }
        return Map.of("project",p,"history",a.is("REQUESTER")?List.of():store.history(id).stream().filter(e->e.ticket()==0||p.tickets.stream().anyMatch(t->t.id==e.ticket())).toList(),
            "demo",integrations.demo,"live",integrations.live,"bridge",!integrations.bridge.isBlank(),"gemini",workflow.ai.enabled(p),"harbor",integrations.harbor&&HarborLab.matches(p));
    }
    @PostMapping("/harbor-checkout/sample")
    Map<String,Integer> sample(Authentication auth,@RequestBody Map<String,String> body){
        Actor a=actor(auth);
        allow(integrations.harbor && a.is("REQUESTER","SUPPORT","ADMIN"));
        var result=new HashMap<String,Integer>();
        store.edit(HarborLab.ID,p->{
            allow(a.manages(p));
            result.put("id",HarborLab.sample(workflow,p,a,body.getOrDefault("scenario","success")).id);
        });
        return result;
    }
    @PostMapping("/{id}/tickets")
    Map<String,Integer> open(Authentication auth,@PathVariable String id,@RequestBody Workflow.Intake req){
        Actor a=actor(auth);Map<String,Integer> result=new HashMap<>();
        store.edit(id,p->{allow(a.manages(p));result.put("id",workflow.open(p,a,req).id);});
        return result;
    }
    @PostMapping("/{id}/tickets/{number}")
    void decide(Authentication auth,@PathVariable String id,@PathVariable int number,@RequestBody Workflow.Decision d){
        Actor a=actor(auth);
        store.edit(id,p->{allow(a.manages(p));workflow.act(p,p.ticket(number),a,d);});
    }
    record Settings(boolean paused, boolean modelAccess,int modelLimit,Set<String> members){}
    @PostMapping("/{id}/settings")
    void configure(Authentication auth,@PathVariable String id,@RequestBody Settings req){
        Actor a=actor(auth);allow(a.is("ADMIN"));
        store.edit(id,p->{
            require(accounts.roles.keySet().containsAll(req.members()),"Unknown user.");
            require(req.modelLimit()>=1&&req.modelLimit()<=100,"Model budget must be between 1 and 100 calls.");
            require(!req.modelAccess() || workflow.ai.enabled(p),"Gemini is not configured.");
            p.paused=req.paused();p.modelAccess=req.modelAccess();p.modelLimit=req.modelLimit();p.members=new LinkedHashSet<>(req.members());p.members.add(a.name());
            store.audit(id,0,a.name(),"Project settings","Paused="+p.paused+", Gemini="+p.modelAccess+", members="+p.members);
        });
    }
    @PostMapping("/{id}/services")
    void service(Authentication auth,@PathVariable String id,@RequestBody Service input){
        Actor a=actor(auth);allow(a.is("ADMIN"));
        store.edit(id,p->{
            String name=field(input.name,80);
            require(CATEGORIES.contains(input.category),"Invalid service category.");
            String repo=input.repo==null?"":input.repo.strip();
            require(repo.isBlank()||integrations.permitted(id,repo),"Add project=owner/repository to SUPPORT_REPOSITORIES first.");
            require(input.branch.matches("[a-zA-Z0-9_-][a-zA-Z0-9._/-]{0,90}")&&!input.branch.contains(".."),"Invalid branch.");
            require(input.ackMinutes>=1&&input.ackMinutes<=1440,"Acknowledgement window must be 1 to 1440 minutes.");
            Service s=p.services.stream().filter(v->v.name.equals(name)).findFirst().orElseGet(()->{
                Service fresh=new Service();fresh.name=name;p.services.add(fresh);return fresh;
            });
            require(repo.isBlank() || p.services.stream().noneMatch(x->x!=s&&repo.equals(x.repo)),"This repository is already mapped to another service.");
            String release=clean(input.release);
            if(!repo.equals(s.repo)||!input.branch.equals(s.branch)||!input.provider.equals(s.provider)||!release.equals(s.release)){
                require(p.tickets.stream().noneMatch(t->t.service.equals(name)&&t.has("DEV testing","Deploying","Rolling back","Production review","DEV validation","DEV review")),"Finish active changes before remapping a service.");
                if(!s.repo.isBlank())integrations.clear(id,s.repo);
                s.syncedAt=s.observedAt=0;s.indexed=0;s.signal=s.revision="";s.syncStatus=repo.isBlank()?"Not connected":"Pending sync";
            }
            s.repo=repo;s.branch=input.branch;s.category=input.category;s.provider=field(input.provider,60);s.release=clip(release,120);
            s.team=field(input.team,80);s.backup=field(input.backup,80);s.channel=field(input.channel,160);
            s.backupChannel=field(input.backupChannel,160);s.verified=input.verified;s.ackMinutes=input.ackMinutes;
            store.audit(id,0,a.name(),"Service configured",s.name+" / "+s.team+" / verified="+s.verified);
        });
    }
    @PostMapping("/{id}/sync")
    void sync(Authentication auth,@PathVariable String id,@RequestBody Map<String,String> input){
        allow(actor(auth).is("ADMIN"));require(!store.get(id,false).paused,"Automation is paused.");
        integrations.sync(id,input.get("service"));
    }
    record Review(int ticket,int version,String action,String proof){}
    @PostMapping("/{id}/knowledge")
    void review(Authentication auth,@PathVariable String id,@RequestBody Review input){
        Actor a=actor(auth);store.edit(id,p->{
            allow(a.manages(p)&&Workflow.canRead(p.ticket(input.ticket()),a));
            knowledge.review(p,input.ticket(),input.version(),a,input.action(),input.proof());
            store.audit(id,input.ticket(),a.name(),"Knowledge "+input.action(),"Revision "+input.version());
        });
    }
}
