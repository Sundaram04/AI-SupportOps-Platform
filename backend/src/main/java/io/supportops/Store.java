package io.supportops;

import static io.supportops.Domain.*;
import java.util.*;
import java.util.function.Consumer;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

@Component
class Store {
    final JdbcTemplate db;
    final TransactionTemplate tx;
    final ObjectMapper json;
    Store(JdbcTemplate db,TransactionTemplate tx,ObjectMapper json){this.db=db;this.tx=tx;this.json=json;}

    List<String> ids(){return db.queryForList("select id from workspaces order by id",String.class);}
    Project get(String id,boolean lock){
        return db.query("select payload from workspaces where id=?"+(lock?" for update":""),(r,i)->
            json.readValue(r.getString(1),Project.class),id).stream().findFirst()
            .orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Project not found"));
    }
    void edit(String id, Consumer<Project> edit){
        tx.executeWithoutResult(s->{
            Project p=get(id,true);
            edit.accept(p);
            db.update("update workspaces set payload=?,revision=revision+1 where id=?",json.writeValueAsString(p),id);
        });
    }
    void create(Project p,String by){
        tx.executeWithoutResult(s->{
            db.update("insert into workspaces(id,payload) values (?,?)",p.id,json.writeValueAsString(p));
            audit(p.id,0,by,"Project created",p.name);
        });
    }
    void audit(String project,int ticket,String actor,String action,String detail){
        db.update("insert into activity(project,ticket,actor,occurred,action,detail) values(?,?,?,?,?,?)",
                project,ticket,actor,now(),action,clip(clean(detail),1200));
    }
    List<Audit> history(String project){
        return db.query("select * from activity where project=? order by id desc limit 500",
            (r,i)->new Audit(r.getLong("id"),r.getInt("ticket"),r.getString("actor"),r.getString("action"),r.getString("detail"),r.getLong("occurred")),project);
    }
    @Bean
    ApplicationRunner initialize(Workflow workflow,@Value("${support.demo}") boolean demo){
        return args->{
            String mode=demo?"demo":"connected";
            var saved=db.queryForList("select environment from instance_mode where singleton=1",String.class);
            if(saved.isEmpty()){
                if(!ids().isEmpty() && demo!=ids().contains("sandbox"))
                    throw new IllegalStateException("Choose a separate database for each operating mode.");
                db.update("insert into instance_mode(singleton,environment) values(1,?)",mode);
            }else if(!mode.equals(saved.getFirst())){
                throw new IllegalStateException("Demo and connected accounts require separate databases.");
            }
            if(workflow.integrations.harbor){
                require(!demo && !workflow.integrations.live && workflow.integrations.bridge.isBlank() &&
                    workflow.integrations.allowed.isBlank() && workflow.ai.enabled(),"Harbor requires an isolated Gemini pilot.");
                HarborLab.seed(this,workflow);
                return;
            }
            if(!demo || ids().contains("sandbox"))return;
            Project p=new Project(); p.id="sandbox";p.name="Platform Operations";
            p.members.addAll(List.of("support","requester","tester","release","auditor","admin"));
            p.services.add(new Service("Customer portal","Development","Web Engineering","Application"));
            p.services.add(new Service("Reporting API","Production support","Reporting Platform","Kubernetes"));
            p.services.add(new Service("Build pipeline","DevOps","DevOps Engineering","GitHub Actions"));
            p.services.add(new Service("Cloud network","Public cloud","Cloud Operations","Azure"));
            p.services.add(new Service("Compute cluster","Private cloud","Infrastructure","OpenStack"));
            p.services.add(new Service("Incident response","Production support","Incident Duty","Local"));
            p.services.add(new Service("Security response","Production support","Security Response","Local"));
            String[][] samples={
                {"Gateway returns 503 after deployment","Reporting API","Production","P2","PDF export returns 503 for three users since the last rollout. CSV exports still work."},
                {"Container image build fails on main","Build pipeline","DEV","P3","Image build failed while restoring the dependency cache after a lockfile update."},
                {"Private subnet cannot reach storage","Cloud network","Staging","P2","Requests time out from the new subnet. Existing clients still work."},
                {"Slow search on the customer portal","Customer portal","Production","P2","Response time increased after a query change. Search is slow for broad terms."},
                {"Virtual machines waiting for capacity","Compute cluster","QA","P3","Five test VMs remain pending after a pool maintenance window."},
                {"Login redirects twice on refresh","Customer portal","Staging","P4","Opening a saved URL causes two redirects. Login still completes."},
                {"Deployment job stuck in queue","Build pipeline","DEV","P3","No runner picked up the new deployment job after an image change."},
                {"Delayed billing report","Reporting API","Production","P3","The hourly report is missing rows from the most recent import."}
            };
            int i=0;
            for(String[] row:samples){
                Ticket t=new Ticket();t.id=++p.nextId;t.title=row[0];t.service=row[1];t.environment=row[2];t.priority=row[3];t.description=row[4];
                t.category=p.service(t.service).category;t.requester="requester";t.owner=i%3==0?"support":p.service(t.service).team;
                t.createdAt=t.updatedAt=now()-minutes(4+i*11);t.dueAt=t.createdAt+minutes(t.priority.equals("P2")?240:1440);
                t.release="R42";t.evidence="Synthetic incident report. "+t.description;t.summary=t.category+" investigation for "+t.service;
                t.hypothesis="Compare the reported failure against the last known healthy release.";
                p.tickets.add(t);i++;
            }
            create(p,"system");
            for(Ticket t:p.tickets)audit(p.id,t.id,"requester","Ticket opened",t.title);
            edit(p.id,project->{
                Actor support=new Actor("support","SUPPORT"),requester=new Actor("requester","REQUESTER");
                for(Ticket t:project.tickets){
                    long recorded=t.updatedAt;
                    if(t.id==1043 || t.id==1047)workflow.act(project,t,support,new Workflow.Decision("change","",0,"",0));
                    if(t.id==1045 || t.id==1049)workflow.act(project,t,support,new Workflow.Decision("suggest","",0,"",0));
                    if(t.id==1049)workflow.act(project,t,requester,new Workflow.Decision("confirm","Verified on a small report",1,"",0));
                    if(t.id==1046)workflow.act(project,t,requester,new Workflow.Decision("escalate","Host capacity needs an operator",0,"",0));
                    t.updatedAt=recorded;
                }
            });
        };
    }
}
