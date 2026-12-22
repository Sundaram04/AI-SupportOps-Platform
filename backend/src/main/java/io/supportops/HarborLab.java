package io.supportops;

import static io.supportops.Domain.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.List;
import java.util.regex.Pattern;

/** Fixed, in-memory release target for one local PostgreSQL project. No arbitrary files or code. */
final class HarborLab {
    static final String ID="harbor-checkout", SERVICE="Checkout gateway", BASE="r18";
    static final String TITLE="Checkout returns 503 after the gateway release";
    static final String EXAMPLE="""
        Synthetic checkout: /checkout returns 503 on release r18. GET /readyz responds HTTP 200, GET /obsolete responds 404.
        File config/gateway.properties contains exactly one line, readiness=/obsolete.
        Our verified r17 setting was readiness=/readyz. For a change, use a unified diff of this single line with hunk header @@ -1 +1 @@.
        Only a support engineer can change this file. A requester can check a second browser or run a small test order.
        """.strip();
    private static final String BEFORE="readiness=/obsolete", AFTER="readiness=/readyz";
    private static final Pattern PATCH=Pattern.compile(
        "(?:diff --git a/config/gateway\\.properties b/config/gateway\\.properties\\n)?"+
        "--- (?:a/)?config/gateway\\.properties\\n\\+\\+\\+ (?:b/)?config/gateway\\.properties\\n"+
        "@@ -1(?:,1)? \\+1(?:,1)? @@\\n-readiness=/obsolete\\n\\+readiness=/readyz");
    static boolean matches(Project p){return ID.equals(p.id);}
    static boolean eligible(Service s){
        return SERVICE.equals(s.name)&&s.repo.isEmpty()&&"Application".equals(s.provider)&&BASE.equals(s.release)&&s.verified;
    }
    static void seed(Store store,Workflow workflow){
        if(store.ids().contains(ID))return;
        store.tx.executeWithoutResult(status->{
            Project p=new Project();
            p.id=ID;p.name="Harbor Checkout";p.modelAccess=true;p.modelLimit=3;
            p.members.addAll(List.of("pilot.admin","pilot.requester","pilot.support","pilot.tester","pilot.release","pilot.auditor"));
            for(String[] row:List.of(
                new String[]{SERVICE,"Production support","Application","Checkout Engineering"},
                new String[]{"Edge network","Public cloud","Azure","Cloud Operations"},
                new String[]{"Build runner","DevOps","Jenkins","Delivery Engineering"},
                new String[]{"Compute pool","Private cloud","OpenStack","Infrastructure"},
                new String[]{"Storefront","Development","Application","Web Engineering"},
                new String[]{"Incident response","Production support","Local","Incident Duty"},
                new String[]{"Security response","Production support","Local","Security Response"})){
                Service s=new Service(row[0],row[1],row[3],row[2]);
                s.release=BASE;s.ackMinutes=15;s.channel="Pilot queue / "+s.team;
                s.backup="Pilot duty team";s.backupChannel="Pilot queue / Operations";
                p.services.add(s);
            }
            store.create(p,"pilot");
            store.edit(ID,project->{
                Ticket t=sample(workflow,project,new Actor("pilot.requester","REQUESTER"),"success");
                store.audit(ID,t.id,"pilot","Example created","Synthetic checkout incident assigned to pilot.requester.");
            });
        });
    }
    static Ticket sample(Workflow workflow,Project p,Actor actor,String scenario){
        String suffix=switch(scenario){
            case "success" -> "";
            case "failure" -> " [fail-dev]";
            case "rollback" -> " [fail-prod]";
            default -> throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST,"Unknown scenario");
        };
        require(matches(p)&&eligible(p.service(SERVICE)),"The checkout fixture has been remapped.");
        return workflow.open(p,actor,new Workflow.Intake(TITLE+suffix,EXAMPLE,SERVICE,"Production","P3"));
    }
    private static int probe(String setting,String path){
        return "/health".equals(path)||("/checkout".equals(path)&&AFTER.equals(setting))?200:503;
    }
    static Integrations.Result run(Ticket t,Run job) throws Exception {
        Attempt a=t.last();
        String diff=a.diff.strip().replace("\r\n","\n");
        if(!PATCH.matcher(diff).matches())
            return new Integrations.Result("Failed","","Local check blocked the diff. Only the one-line change from /obsolete to /readyz in config/gateway.properties is permitted.");
        String setting=diff.substring(diff.lastIndexOf('\n')+2);
        String digest="sha256:"+HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(setting.getBytes(StandardCharsets.UTF_8)));
        if("DEV".equals(job.stage)){
            boolean pass=probe(BEFORE,"/checkout")==503&&probe(setting,"/checkout")==200&&probe(setting,"/health")==200;
            if(!pass||t.title.contains("[fail-dev]"))
                return new Integrations.Result("Failed",digest,"Local DEV control failed. Release blocked.");
            return new Integrations.Result("Passed",digest,"Harbor DEV reproduced checkout 503. The reviewed patch returned 200 for /checkout and /health in the local fixture.");
        }
        require(digest.equals(a.digest)&&digest.equals(job.artifact),"Artifact mismatch");
        if("Rollback".equals(job.stage))return new Integrations.Result("Passed",digest,"Local simulation restored the previous configuration. Verify the original fault with support.");
        require("Production".equals(job.stage),"Unknown stage");
        if(t.title.contains("[fail-prod]"))return new Integrations.Result("Failed",digest,"Simulated canary failed. Rollback requested.");
        return new Integrations.Result("Passed",digest,"Harbor release simulation passed. The DEV artifact matched and checkout returned 200. No infrastructure was changed.");
    }
}
