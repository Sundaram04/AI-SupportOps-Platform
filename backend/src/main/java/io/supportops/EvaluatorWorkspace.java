package io.supportops;

import static io.supportops.Domain.*;
import java.util.*;

// Build a fresh read-only view from examples only. It has no Store, jobs or integrations.
final class EvaluatorWorkspace {
    private static Ticket incident(Project p,Service service,String title,String details,String priority,
                                   String environment,String status,int age,long time) {
        Ticket t=new Ticket();
        t.id=++p.nextId;t.title=title;t.description=details;t.service=service.name;t.category=service.category;
        t.owner=service.team;t.requester="Sample requester";t.release=service.release;
        t.status=status;t.environment=environment;t.priority=priority;
        t.updatedAt=time-minutes(age);t.createdAt=t.updatedAt-minutes(32);t.dueAt=t.createdAt+minutes(240);
        t.summary=title+" · "+service.name+" · "+environment;
        t.evidence="Sample incident report. "+details;
        t.hypothesis="Compare the latest configuration with the last healthy release.";
        p.tickets.add(t);
        return t;
    }

    private static Attempt proposal(Ticket t,String action,String test) {
        Attempt a=new Attempt();
        a.author="Sample support";a.model="Example proposal";a.number=t.attempts.size()+1;
        a.kind="Advice";a.action=action;a.test=test;a.source=t.release;
        a.createdAt=t.createdAt+minutes(5*a.number);
        t.attempts.add(a);
        return a;
    }

    static Map<String,Object> view() {
        long time=now();
        Project p=new Project();p.id="sample";p.name="Harbor Checkout · Demo";
        var gateway=new Service("Checkout gateway","Production support","Checkout team","Kubernetes");
        var builds=new Service("Build pipeline","DevOps","Delivery team","GitHub Actions");
        var network=new Service("Cloud network","Public cloud","Network team","Azure");
        var cluster=new Service("Compute cluster","Private cloud","Infrastructure team","OpenStack");
        var reports=new Service("Order reports","Development","Reporting team","Application");
        p.services.addAll(List.of(gateway,builds,network,cluster,reports));
        Ticket t=incident(p,gateway,"Checkout returns 503 after a release",
            "Checkout fails after the gateway rollout. The readiness check returns 404 on /obsolete and 200 on /readyz.",
            "P2","Production","Production review",3,time);
        t.hypothesis="The probe uses a retired endpoint, so the gateway receives no traffic.";
        proposal(t,"Retry a test checkout in a fresh browser session.","The basket should reach payment.").outcome="Still affected";
        t.notes.add(new Note("Sample requester","The same basket failed in a second browser.",t.createdAt+minutes(8)));
        Attempt change=proposal(t,"Restore the gateway readiness path.","Checkout and a separate control request must both return 200.");
        change.kind="Change";change.diff="- readiness=/obsolete\n+ readiness=/readyz";
        change.devApprover="Sample tester";change.devTime=t.updatedAt-minutes(7);
        change.risk="Checkout may be unavailable during the rollout.";change.rollback="Restore the last healthy gateway release.";
        Run run=new Run();run.stage="DEV";run.state="Passed";run.attempt=2;run.id="sample-dev-42";run.actor=change.devApprover;
        run.started=change.devTime;run.ended=t.updatedAt-minutes(2);run.detail="Sample DEV run reproduced 503. Checkout and the control returned 200 after the fix.";
        t.runs.add(run);
        Ticket build=incident(p,builds,"Build waits for a runner","The queue grew after the shared runner pool was upgraded.",
            "P3","DEV","Advice offered",12,time);
        proposal(build,"Check the runner labels against the job requirements.","Confirm a test build starts on a matching runner.");
        incident(p,network,"New subnet cannot reach storage","Storage requests time out only from the new staging subnet.",
            "P2","Staging","Investigating",19,time);
        Ticket vm=incident(p,cluster,"Test machines waiting for capacity","Five instances are pending after pool maintenance.",
            "P3","QA","Handoff required",34,time);
        vm.contact="Infrastructure team · Sample queue";vm.backup="Duty engineer";vm.ackDue=time+minutes(25);
        vm.handoff="Sample handoff · Five QA machines are waiting for capacity. Confirm the free hosts in the affected pool before retrying.";
        vm.reason="Operator review requested";
        Ticket done=incident(p,reports,"Order export omits the last hour","The hourly export uses a stale reporting window.",
            "P3","Production","Closed",65,time);
        done.closedAt=done.updatedAt;done.resolution="Refresh the reporting window before generating the export.";
        proposal(done,done.resolution,"Compare the export count with the source for the same hour.").outcome="Confirmed";
        Lesson l=new Lesson();l.ticket=done.id;l.title=done.title;l.fix=done.resolution;l.service=reports.name;l.release=reports.release;
        l.status="Published";l.version=1;l.owner="Sample support";l.reviewer="Sample reviewer";
        l.proof="The requester confirmed the row counts match.";l.expires=time+minutes(90*1440);p.lessons.add(l);
        var history=new ArrayList<Audit>();
        for(Ticket item:p.tickets){
            history.add(new Audit(history.size()+1,item.id,item.owner,item.status,item.title,item.updatedAt));
            history.add(new Audit(history.size()+1,item.id,item.requester,"Ticket opened",item.description,item.createdAt));
        }
        history.sort(Comparator.comparingLong(Audit::at).reversed());
        return Map.of("project",p,"history",history,"demo",false,"live",false,"bridge",false,"gemini",false,"harbor",false);
    }
}
