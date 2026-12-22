package io.supportops;

import static io.supportops.Domain.*;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

@Component
class Workflow {
    final Store store;
    final Intelligence ai;
    final Knowledge knowledge;
    final Integrations integrations;

    Workflow(Store store,Intelligence ai,Knowledge knowledge,Integrations integrations){
        this.store=store;this.ai=ai;this.knowledge=knowledge;this.integrations=integrations;
    }
    record Intake(String title,String description,String service,String environment,String priority){}
    record Decision(String action,String note,int attempt,String artifact,int parent){}
    Ticket open(Project p,Actor who,Intake in){
        allow(!who.is("AUDITOR"));
        Service s=p.service(in.service());Ticket t=new Ticket();
        t.id=++p.nextId;t.title=field(in.title(),150);t.description=field(in.description(),3000);
        require(ENVIRONMENTS.contains(in.environment()) && PRIORITIES.contains(in.priority()),"Select an environment and priority.");
        t.service=s.name;t.environment=in.environment();t.category=Intelligence.category(t.title+" "+t.description,s.category);
        t.requester=who.name();t.owner=s.verified?s.team:"Unassigned";t.priority=in.priority();t.release=s.release;
        t.createdAt=t.updatedAt=now();
        t.dueAt=now()+minutes(switch(t.priority){case "P1"->30;case "P2"->240;case "P3"->1440;default->4320;});
        if(t.sensitive()){t.priority="P1";t.dueAt=now()+minutes(30);}
        p.tickets.addFirst(t);
        ai.diagnose(t,s,integrations.context(p,t));
        store.audit(p.id,t.id,who.name(),"Ticket opened",t.title);
        if(t.urgent())handoff(p,t,t.sensitive()?"Potential security incident":"Critical incident");
        return t;
    }
    static boolean canRead(Ticket t,Actor actor){
        if(t.requester.equals(actor.name()))return true;
        if(t.sensitive())return actor.is("ADMIN","SUPPORT");
        return !actor.is("REQUESTER");
    }
    static void state(Ticket t,String... expected){
        require(t.has(expected),"This action is unavailable in the current state. Refresh the ticket.");
    }
    static String time(long stamp){return java.time.Instant.ofEpochMilli(stamp).toString();}
    void handoff(Project p,Ticket t,String reason){
        String route=t.sensitive()?"Security response":t.priority.equals("P1")?"Incident response":t.service;
        var selected=p.services.stream().filter(s->s.name.equals(route)&&s.verified).findFirst();
        if(selected.isEmpty() && !t.sensitive()) selected=p.services.stream().filter(s->s.name.equals("Project support")&&s.verified).findFirst();
        t.reason=reason;t.status="Handoff required";t.owner="Support queue";t.acceptedAt=0;
        t.ackDue=now()+minutes(selected.map(s->s.ackMinutes).orElse(15));
        t.contact=selected.map(s->s.team+" via "+s.channel).orElse("Routing blocked. Use the organisation's established help desk");
        t.backup=selected.map(s->s.backup+" via "+s.backupChannel).orElse("Internal duty queue");
        String attempts=t.attempts.stream().map(a->"#"+a.number+" "+a.kind+" at "+time(a.createdAt)+" — "+a.action+" / "+a.outcome)
            .collect(Collectors.joining("\n"));
        String runs=t.runs.stream().map(r->r.stage+" "+r.id+" / "+r.state).collect(Collectors.joining("\n"));
        t.handoff=clean("Please contact "+t.contact+". Include INC-"+t.id+".\nReason: "+reason+". AI remedies stopped after "+t.attempts.size()+" of 3."+
            "\nIf nobody accepts by "+time(t.ackDue)+", reach "+t.backup+".\n\nINC-"+t.id+" / "+t.priority+" / "+t.service+" / "+t.environment+
            "\nFirst reported "+time(t.createdAt)+" — "+t.title+"\nImpact and reproduction: "+t.description+"\nRelease: "+(t.release.isBlank()?"Unknown":t.release)+
            "\nUnconfirmed hypothesis: "+t.hypothesis+"\nObservations: "+t.notes.stream().map(Note::text).collect(Collectors.joining(" / "))+
            "\nSolutions tried:\n"+(attempts.isEmpty()?"None":attempts)+"\nRun history:\n"+(runs.isEmpty()?"No deployment or test run":runs)+
            "\nProduction: "+t.runs.stream().filter(r->!r.stage.equals("DEV")).reduce((a,b)->b).map(r->r.stage+" "+r.state+" — confirm current health").orElse("No production operation by SupportOps")+
            "\nPlease accept ownership, verify the affected "+t.service+" configuration against the last healthy release, and post the next update.");
        store.audit(p.id,t.id,"workflow","Handoff required",reason+" / "+t.contact);
    }
    void fail(Project p,Ticket t,String reason){
        t.last().outcome=reason;
        if(t.attempts.size()>=LIMIT)handoff(p,t,"Three unsuccessful solutions");
        else t.status="Needs investigation";
    }
    void queue(Project p,Ticket t,Actor who,String stage){
        Service s=p.service(t.service);Attempt a=t.last();
        require(!p.paused,"Automation is paused.");
        require(!a.source.isBlank()&&a.source.equals(s.release),"Release changed or unknown. Hand off for revalidation.");
        require(integrations.canDispatch(p,s,stage),HarborLab.matches(p)?"Only Checkout gateway supports Harbor release simulations.":"No authorised pipeline or fresh telemetry. Configure the operations bridge first.");
        Run r=new Run();r.stage=stage;r.actor=who.name();r.attempt=a.number;r.artifact=a.digest;r.base=a.source;
        t.runs.add(r);t.status=stage.equals("DEV")?"DEV testing":stage.equals("Production")?"Deploying":"Rolling back";
    }
    void act(Project p,Ticket t,Actor who,Decision d){
        allow(canRead(t,who) && !who.is("AUDITOR"));
        boolean owner=t.requester.equals(who.name()),support=who.is("SUPPORT","ADMIN");
        String note=clean(d.note());require(note.length()<=1800,"Please keep the note below 1,800 characters.");
        String before=t.status;
        require(t.parent==null,"This is a linked duplicate. Work on its parent ticket.");
        require(d.attempt()==t.attempts.size(),"This ticket has a newer solution. Refresh before continuing.");
        Service s=p.service(t.service);
        switch(d.action()){
            case "note" -> {require(!t.has("Closed"),"Reopen first.");t.notes.add(new Note(who.name(),field(note,1800),now()));}
            case "claim" -> {allow(support);state(t,"Investigating","Needs investigation","Advice offered");t.owner=who.name();}
            case "link" -> {
                allow(support);state(t,"Investigating");require(t.attempts.isEmpty(),"Only untried reports can be linked.");
                Ticket parent=p.ticket(d.parent());
                require(parent.id!=t.id && parent.parent==null && parent.service.equals(t.service) && parent.environment.equals(t.environment) && !parent.has("Closed"),"Choose an active parent for the same service and environment.");
                t.parent=parent.id;t.status="Linked";t.owner=parent.owner;
            }
            case "suggest","change" -> {
                state(t,"Investigating","Needs investigation");
                require(!p.paused && !t.urgent() && t.attempts.size()<LIMIT,"Automation is paused or locked.");
                require(!d.action().equals("change") || support,"A support engineer must prepare the change.");
                if(t.dueAt<=now()){handoff(p,t,"Service deadline reached");break;}
                if(!t.attempts.isEmpty())require(!d.action().equals("suggest") || t.attempts.stream().noneMatch(a->a.kind.equals("Advice")),"Advice was already tried. Request a change review.");
                if(!note.isBlank())t.notes.add(new Note(who.name(),note,now()));
                if(!integrations.demo && d.action().equals("change") && (!p.modelAccess || !ai.enabled(p))){handoff(p,t,"A reviewed change needs Gemini or a human engineer");break;}
                ai.diagnose(t,s,integrations.context(p,t));
                Attempt candidate;
                try { candidate=ai.propose(p,t,who,d.action().equals("change")); }
                catch(Intelligence.ProviderFailure failure){handoff(p,t,failure.getMessage());break;}
                if(candidate==null){handoff(p,t,"No distinct, validated remedy available");break;}
                t.verifiedBy="";t.attempts.add(candidate);t.status=candidate.kind.equals("Advice")?"Advice offered":"DEV review";
            }
            case "failed" -> {
                state(t,"Advice offered","DEV validation","Confirm recovery");
                allow(t.has("DEV validation")?who.is("TESTER"):owner||support);
                String reason=field(note,1000);
                if(t.has("Confirm recovery")){if(!t.attempts.isEmpty())t.last().outcome=reason;t.notes.add(new Note(who.name(),reason,now()));handoff(p,t,"Recovery not confirmed");}
                else fail(p,t,reason);
            }
            case "approve-dev" -> {
                state(t,"DEV review");Attempt a=t.last();allow(who.is("TESTER")&&!who.name().equals(a.author));
                require(now()-a.createdAt<minutes(1440),"Proposal expired. Reject or escalate.");
                a.devApprover=who.name();a.devTime=now();queue(p,t,who,"DEV");
            }
            case "verify-dev" -> {
                state(t,"DEV validation");allow(who.is("TESTER"));
                t.verifiedBy=who.name();t.notes.add(new Note(who.name(),field(note,1000),now()));
                t.status=t.environment.equals("Production")?"Production review":"Confirm recovery";
            }
            case "approve-prod" -> {
                state(t,"Production review");Attempt a=t.last();
                allow(who.is("RELEASE") && !List.of(a.author,a.devApprover,t.verifiedBy).contains(who.name()));
                require(!t.verifiedBy.isBlank() && !a.digest.isBlank() && a.digest.equals(d.artifact()) && now()-a.devTime<minutes(1440),"Missing, changed or expired DEV evidence.");
                a.prodApprover=who.name();a.prodTime=now();queue(p,t,who,"Production");
            }
            case "rollback" -> {
                state(t,"Confirm recovery","Handoff required","Human investigating");
                allow(who.is("RELEASE"));require(!t.runs.isEmpty()&&t.runs.getLast().stage.equals("Production")&&t.runs.getLast().state.equals("Passed"),"No completed live release to roll back.");
                queue(p,t,who,"Rollback");
            }
            case "reject" -> {
                state(t,"DEV review","Production review");allow(t.has("DEV review")?who.is("TESTER"):who.is("RELEASE"));
                fail(p,t,"Rejected: "+field(note,700));
            }
            case "escalate" -> {
                require(!t.has("Closed","Handoff required","Human investigating","Rolling back"),"Human follow-up already requested or ticket closed.");
                require(t.runs.stream().noneMatch(r->r.state.equals("Running")),"A job is in progress. Pause the project and reconcile it first.");
                t.runs.stream().filter(r->r.state.equals("Queued")).forEach(r->r.state="Cancelled");
                if(!t.attempts.isEmpty() && t.last().outcome.equals("Pending"))t.last().outcome="Stopped by "+who.name();
                handoff(p,t,note.isBlank()?"Human help requested":note);
            }
            case "accept" -> {allow(support);state(t,"Handoff required");t.status="Human investigating";t.acceptedAt=now();t.owner=who.name();}
            case "human-fix" -> {
                allow(support && who.name().equals(t.owner));state(t,"Human investigating");
                t.resolution=field(note,1500);t.resolvedBy=who.name();t.status="Confirm recovery";
            }
            case "confirm" -> {
                state(t,"Advice offered","Confirm recovery");allow((owner || support) && !who.name().equals(t.resolvedBy));
                if(t.resolution.isBlank()){
                    var a=t.last();a.outcome="Confirmed";t.resolution=a.action;t.resolvedBy=a.author;
                }
                if(!note.isBlank())t.notes.add(new Note(who.name(),note,now()));
                t.status="Closed";t.closedAt=now();knowledge.draft(p,t,who);
            }
            case "reopen" -> {
                state(t,"Closed");allow(owner||support);
                t.notes.add(new Note(who.name(),field(note,1000),now()));
                p.lessons.stream().filter(l->l.ticket==t.id).forEach(l->l.status="Suspended");
                t.resolution="";t.resolvedBy="";t.closedAt=0;
                handoff(p,t,"Reopened after reported recovery");
            }
            default -> throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST,"Unknown action");
        }
        t.updatedAt=now();
        store.audit(p.id,t.id,who.name(),d.action(),before+" → "+t.status+" / "+t.attempts.size()+" of 3. "+note);
    }
}
