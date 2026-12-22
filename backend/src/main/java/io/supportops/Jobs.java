package io.supportops;

import static io.supportops.Domain.*;
import java.util.*;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
class Jobs {
    final Store store;
    final Workflow workflow;
    final Integrations integrations;
    final SecurityConfig accounts;
    Jobs(Store store, Workflow workflow,Integrations integrations,SecurityConfig accounts){this.accounts=accounts;this.store=store;this.workflow=workflow;this.integrations=integrations;}

    @Scheduled(initialDelay=3500,fixedDelayString="${support.job-delay:2500}")
    void process(){
        for(String id:store.ids()){
            Project snapshot=store.get(id,false);
            for(Ticket t:snapshot.tickets){
                if(t.runs.isEmpty())continue;
                Run current=t.runs.getLast();
                if(current.state.equals("Queued"))execute(id,t.id,current.id);
                else if(current.state.equals("Running") && current.started<now()-minutes(integrations.demo||integrations.harbor?3:60)){
                    finish(id,t.id,current.id,new Integrations.Result("Unknown","","Interrupted job. Reconcile the provider run before taking further action."));
                }
            }
        }
    }
    // A pending response can only be polled. Replaying a dispatch could release twice.
    @Scheduled(initialDelay=15000,fixedDelay=15000)
    void poll(){
        if(integrations.demo||integrations.harbor)return;
        for(String id:store.ids())for(Ticket t:store.get(id,false).tickets){
            if(t.runs.isEmpty())continue;
            Run r=t.runs.getLast();
            if(!r.state.equals("Running") || now()-r.started<15000)continue;
            Integrations.Result update;
            try{update=integrations.status(r,t.last());}
            catch(Exception e){continue;} // The independent deadline still applies.
            if(!update.state().equals("Running"))finish(id,t.id,r.id,update);
        }
    }
    void execute(String id,int ticket,String runId){
        var job=new ArrayList<Project>();
        store.edit(id,p->{
            Ticket t=p.ticket(ticket);Run r=t.runs.getLast();
            if(!r.id.equals(runId)||!r.state.equals("Queued"))return;
            Attempt a=t.last();Service s=p.service(t.service);
            boolean prod=r.stage.equals("Production");
            boolean removed=!integrations.demo && (!p.members.contains(a.devApprover) || !"TESTER".equals(accounts.roles.get(a.devApprover))
                || (prod && (!p.members.contains(t.verifiedBy) || !"TESTER".equals(accounts.roles.get(t.verifiedBy))))
                || (!r.stage.equals("DEV") && (!p.members.contains(r.actor) || !"RELEASE".equals(accounts.roles.get(r.actor)))));
            if(removed || p.paused || t.urgent() || r.attempt!=a.number || !s.release.equals(r.base) || r.started<now()-minutes(10)
                    || a.devApprover.isBlank() || !integrations.canDispatch(p,s,r.stage)
                    || (prod && (a.prodApprover.isBlank() || !a.digest.equals(r.artifact) || t.verifiedBy.isBlank()))){
                r.state="Blocked";r.ended=now();workflow.handoff(p,t,"Job authorisation is stale or automation is paused");return;
            }
            r.state="Running";r.started=now();job.add(p);
            store.audit(id,ticket,r.actor,"Job started",r.stage+" / "+runId);
        });
        if(job.isEmpty())return;
        Project p=job.getFirst();Ticket t=p.ticket(ticket);
        Integrations.Result result;
        try{result=integrations.execute(p,t,t.runs.getLast());}
        catch(Exception e){result=new Integrations.Result("Unknown","","Result not verified. Reconcile this run ID with the pipeline. No automatic retry.");}
        if(!result.state().equals("Running"))finish(id,ticket,runId,result);
    }
    void finish(String id,int ticket,String runId,Integrations.Result result){
        store.edit(id,p->{
            Ticket t=p.ticket(ticket);Run r=t.runs.getLast();
            if(!r.id.equals(runId)||!r.state.equals("Running"))return;
            r.ended=t.updatedAt=now();r.state=result.state();r.detail=result.detail();r.artifact=result.artifact();
            store.audit(id,ticket,"worker",r.stage+" "+r.state,r.id+" / "+r.detail);
            if(r.state.equals("Unknown")||p.paused||t.urgent()){
                workflow.handoff(p,t,"Reconcile job "+runId+" with the operator");return;
            }
            if(r.stage.equals("DEV")){
                if(r.state.equals("Passed")){
                    t.last().digest=r.artifact;t.status="DEV validation";
                }else workflow.fail(p,t,r.detail);
            }else if(r.stage.equals("Production")){
                if(r.state.equals("Passed"))t.status="Confirm recovery";
                else{
                    t.last().outcome=r.detail;
                    try {workflow.queue(p,t,new Actor(r.actor,"RELEASE"),"Rollback");}
                    catch(Exception e){workflow.handoff(p,t,"Production failed. Recovery requires the incident lead.");}
                }
            }else{
                t.last().outcome="Rollback "+r.state;
                workflow.handoff(p,t,"Production recovery "+r.state.toLowerCase(Locale.ROOT)+". Verify service health.");
            }
        });
    }
    @Scheduled(initialDelay=15000,fixedDelay=30000)
    void deadlines(){
        for(String id:store.ids())for(Ticket item:store.get(id,false).tickets){
            if(!overdue(item))continue;
            store.edit(id,p->{
                Ticket t=p.ticket(item.id);
                if(!overdue(t))return;
                if(t.has("Handoff required")){
                    t.owner=t.backup;t.handoff+="\nAcknowledgement overdue. Please contact "+t.backup+".";
                    store.audit(id,t.id,"workflow","Acknowledgement overdue",t.backup);
                }else workflow.handoff(p,t,"Service deadline reached");
                t.updatedAt=now();
            });
        }
    }
    boolean overdue(Ticket t){
        if(t.has("Handoff required"))return t.ackDue<now()&&!t.owner.equals(t.backup);
        return t.dueAt<now()&&!t.has("Closed","Linked","Human investigating","Rolling back","Deploying","DEV testing");
    }
}
