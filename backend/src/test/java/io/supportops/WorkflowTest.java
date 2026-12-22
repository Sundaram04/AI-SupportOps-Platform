package io.supportops;

import static io.supportops.Domain.*;
import static org.junit.jupiter.api.Assertions.*;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest(properties={"spring.datasource.url=jdbc:h2:mem:workflow;DB_CLOSE_DELAY=-1","support.demo=true","support.model=none","spring.ai.model.chat=none","support.live=false","support.bridge=","support.repo-allow=","server.address=127.0.0.1"})
class WorkflowTest {
    @Autowired Store store;
    @Autowired Workflow engine;
    @Autowired Jobs jobs;
    @Autowired Knowledge knowledge;
    Actor user=new Actor("requester","REQUESTER"), developer=new Actor("support","SUPPORT"),
        tester=new Actor("tester","TESTER"), release=new Actor("release","RELEASE");
    Project p;
    Ticket t;

    @BeforeEach void init(){
        p=new Project();p.name="Test";p.id=UUID.randomUUID().toString();
        p.services.add(new Service("Reports","Production support","Report team","Local"));
        store.create(p,"test");t=create("HTTP 503 while exporting reports");
    }
    Ticket create(String title){
        return engine.open(p,user,new Workflow.Intake(title,"HTTP 503 when exporting invoices","Reports","Production","P2"));
    }
    void act(Actor who,String action){
        engine.act(p,t,who,new Workflow.Decision(action,"Recorded validation evidence",t.attempts.size(),t.attempts.isEmpty()?"":t.last().digest,0));
    }
    void execute(){
        store.edit(p.id,x->{x.tickets=p.tickets;x.nextId=p.nextId;});
        jobs.execute(p.id,t.id,t.runs.getLast().id);
        int id=t.id;p=store.get(p.id,false);t=p.ticket(id);
    }
    void dev(){
        act(developer,"change");act(tester,"approve-dev");execute();
    }
    @Test void adviceCanBeConfirmedAndLearned(){
        act(user,"suggest");act(user,"confirm");assertEquals("Closed",t.status);
        assertTrue(knowledge.match(p,create("HTTP 503 while exporting reports")).isEmpty());
        var l=p.lessons.getFirst();
        assertThrows(ResponseStatusException.class,()->knowledge.review(p,t.id,1,user,"publish","Evidence"));
        knowledge.review(p,t.id,1,developer,"publish","Reproduced on R42");
        Ticket next=create("HTTP 503 while exporting reports");assertEquals(l,knowledge.match(p,next).orElseThrow());
        next.release="R43";assertTrue(knowledge.match(p,next).isEmpty());
        act(user,"reopen");assertEquals("Suspended",l.status);assertEquals(1,t.attempts.size());
    }
    @Test void thirdFailureLocksRemediesAndAllowsHumanRecovery(){
        act(user,"suggest");act(user,"failed");
        for(int i=0;i<2;i++){act(developer,"change");act(tester,"reject");}
        assertEquals(3,t.attempts.size());assertEquals("Handoff required",t.status);
        assertTrue(t.handoff.contains("Report team"));assertTrue(t.handoff.contains("#3"));
        assertThrows(ResponseStatusException.class,()->act(developer,"change"));
        act(developer,"accept");act(developer,"human-fix");act(user,"confirm");
        act(user,"reopen");assertThrows(ResponseStatusException.class,()->act(developer,"change"));
    }
    @Test void successfulThirdAttemptDoesNotEscalate(){
        act(user,"suggest");act(user,"failed");act(developer,"change");act(tester,"reject");
        dev();act(tester,"verify-dev");act(release,"approve-prod");execute();act(user,"confirm");
        assertEquals("Closed",t.status);assertEquals(3,t.attempts.size());
    }
    @Test void releaseRequiresManualValidationAndExactDigest(){
        act(developer,"change");assertThrows(ResponseStatusException.class,()->act(developer,"approve-dev"));
        act(tester,"approve-dev");execute();
        assertThrows(ResponseStatusException.class,()->act(release,"approve-prod"));
        act(tester,"verify-dev");
        assertThrows(ResponseStatusException.class,()->act(tester,"approve-prod"));
        assertThrows(ResponseStatusException.class,()->engine.act(p,t,release,new Workflow.Decision("approve-prod","",1,"different",0)));
        act(release,"approve-prod");execute();assertEquals(t.runs.getFirst().artifact,t.runs.getLast().artifact);
        act(user,"confirm");assertEquals("Closed",t.status);
    }
    @Test void failedCanaryTriggersRecoveryAndHandoff(){
        t.title+=" [fail-prod]";dev();act(tester,"verify-dev");act(release,"approve-prod");execute();
        assertEquals("Rolling back",t.status);execute();assertEquals("Handoff required",t.status);
        assertEquals(1,t.attempts.size());assertEquals("Rollback",t.runs.getLast().stage);
    }
    @Test void failedDevCannotReachLive(){
        t.title+=" [fail-dev]";dev();assertEquals("Needs investigation",t.status);
        assertThrows(ResponseStatusException.class,()->act(release,"approve-prod"));
    }
    @Test void criticalIncidentEscalatesWithoutSuggestions(){
        t=engine.open(p,user,new Workflow.Intake("Missing service","All clients","Reports","Production","P1"));
        assertTrue(t.handoff.contains("Routing blocked"));assertTrue(t.attempts.isEmpty());
        assertThrows(ResponseStatusException.class,()->act(user,"suggest"));
    }
    @Test void stopControlAndRoleBoundaries(){
        p.paused=true;assertThrows(ResponseStatusException.class,()->act(user,"suggest"));
        p.paused=false;assertFalse(Workflow.canRead(t,new Actor("other","REQUESTER")));
        assertThrows(ResponseStatusException.class,()->act(user,"change"));
        act(user,"escalate");assertThrows(ResponseStatusException.class,()->act(user,"accept"));
        assertTrue(t.attempts.isEmpty());
    }
    @Test void staleReleaseBlocksDispatch(){
        act(developer,"change");p.services.getFirst().release="R44";
        assertThrows(ResponseStatusException.class,()->act(tester,"approve-dev"));
    }
    @Test void duplicateRequestsCannotConsumeTwoSlots() throws Exception {
        store.edit(p.id,x->x.tickets=p.tickets);
        Callable<Boolean> publish=()->{
            try{store.edit(p.id,x->engine.act(x,x.ticket(t.id),user,new Workflow.Decision("suggest","",0,"",0)));return true;}
            catch(ResponseStatusException ex){return false;}
        };
        try(var executor=Executors.newVirtualThreadPerTaskExecutor()){
            var results=executor.invokeAll(List.of(publish,publish));assertNotEquals(results.get(0).get(),results.get(1).get());
        }
        assertEquals(1,store.get(p.id,false).ticket(t.id).attempts.size());
    }

    @Test void everyLocalFixtureIsReproducibleAndRejectsUnreviewedEdits() throws Exception {
        Run r=new Run();r.stage="DEV";
        act(developer,"change");
        for(String category:CATEGORIES)for(int i=0;i<2;i++){
            t.category=category;t.last().diff=DemoLab.fixture(category,i).diff();
            var first=DemoLab.run(t,r);assertEquals("Passed",first.state());
            assertEquals(first,DemoLab.run(t,r));assertTrue(first.artifact().matches("sha256:[a-f0-9]{64}"));
            t.last().diff+="\n+extra=true";
            assertEquals("Failed",DemoLab.run(t,r).state());
        }
    }
    @Test void monitoringFormats(){
        var aws=Inbound.parse("aws",store.json.readTree("""
            {"detail":{"alarmName":"network","state":{"value":"ALARM","reason":"Timeout"}}}
            """));
        assertEquals("network",aws.title());assertFalse(aws.resolved());
        var azure=Inbound.parse("azure",store.json.readTree("""
            {"data":{"essentials":{"alertRule":"CPU","severity":"Sev0","monitorCondition":"Fired"}}}
            """));
        assertTrue(azure.critical());
        assertTrue(Inbound.parse("gcp",store.json.readTree("""
            {"incident":{"state":"closed","policy_name":"missing metrics"}}
            """)).resolved());
        assertTrue(Inbound.parse("alertmanager",store.json.readTree("""
            {"status":"firing","commonLabels":{"alertname":"Readiness","severity":"critical"}}
            """)).critical());
        assertThrows(ResponseStatusException.class,()->Inbound.parse("azure",store.json.readTree("{}")));
    }
    @Test void githubWebhookVerificationAndReferenceExclusion() throws Exception {
        assertEquals("sha256=757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17",
            Inbound.signature("It's a Secret to Everybody",Inbound.bytes("Hello, World!")));
        assertFalse(Inbound.same("expected","wrong"));
        var connector=new Integrations(store,store.json);
        connector.allowed="demo=aeravt-verto/verto-platform-v3,demo=Sundaram04/support-ops-agent,demo=sample/service";
        assertFalse(connector.permitted("demo","aeravt-verto/verto-platform-v3"));
        assertFalse(connector.permitted("demo","Sundaram04/support-ops-agent"));
        assertTrue(connector.permitted("demo","sample/service"));
        assertFalse(connector.permitted("other","sample/service"));
    }
    @Test void bridgeAcceptsPendingAndRejectsDifferentArtifactOrRun(){
        Run r=new Run();r.stage="Production";
        Attempt a=new Attempt();a.digest="sha256:"+"e".repeat(64);
        var response=store.json.createObjectNode().put("runId",r.id).put("state","Running");
        assertEquals("Running",Integrations.decode(response,r,a).state());
        response.put("state","Passed").put("verified",true).put("detail","Healthy").put("artifact","sha256:"+"f".repeat(64));
        assertThrows(ResponseStatusException.class,()->Integrations.decode(response,r,a));
        response.put("artifact",a.digest);
        assertEquals("Passed",Integrations.decode(response,r,a).state());
        response.put("runId","another");
        assertThrows(ResponseStatusException.class,()->Integrations.decode(response,r,a));
    }
    @Test void sensitiveIssuesSkipAutomationAndLessons(){
        t=create("Reported data breach");
        assertEquals("Handoff required",t.status);assertFalse(Workflow.canRead(t,tester));
        act(developer,"accept");act(developer,"human-fix");act(user,"confirm");
        assertTrue(p.lessons.isEmpty());
    }
    @Test void missedAcknowledgementRoutesToBackup(){
        act(user,"escalate");t.ackDue=now()-1;
        store.edit(p.id,x->x.tickets=p.tickets);jobs.deadlines();
        Ticket updated=store.get(p.id,false).ticket(t.id);
        assertEquals(t.backup,updated.owner);assertTrue(updated.handoff.contains("overdue"));
    }

    @Test void indexContinuesTheSameCommitAndReusesUnchangedBlobs(){
        var connector=new Integrations(store,store.json){
            int downloads=0;
            @Override tools.jackson.databind.JsonNode request(String url,String token,Object body){
                assertNull(body);
                String hash="b".repeat(40);
                if(url.contains("/commits/"))return json.createObjectNode().put("sha",hash);
                if(url.contains("/git/trees/")){
                    var result=json.createObjectNode();
                    var tree=result.putArray("tree");
                    for(int i=0;i<103;i++)tree.addObject().put("type","blob").put("path","src/Export"+i+".java").put("sha",hash).put("size",70);
                    tree.addObject().put("type","blob").put("path","src/secrets.java").put("sha",hash);
                    return result;
                }
                assertTrue(url.contains("/git/blobs/"));downloads++;
                String source="HTTP 503 exporting invoices api_key=privatevalue";
                return json.createObjectNode().put("content",Base64.getEncoder().encodeToString(Inbound.bytes(source)));
            }
        };
        connector.allowed=p.id+"=example/service";connector.demo=true;
        store.edit(p.id,project->project.service(t.service).repo="example/service");
        connector.sync(p.id,t.service);
        var snapshot=store.get(p.id,false);
        assertEquals("Indexing",snapshot.service(t.service).syncStatus);
        assertEquals(100,snapshot.service(t.service).indexed);
        connector.sync(p.id,t.service);
        connector.sync(p.id,t.service);
        snapshot=store.get(p.id,false);
        assertEquals(103,snapshot.service(t.service).indexed);
        assertEquals(103,connector.downloads);
        assertEquals("Indexed",snapshot.service(t.service).syncStatus);
        assertTrue(connector.context(snapshot,t).contains("src/Export"));
        assertFalse(connector.context(snapshot,t).contains("privatevalue"));
    }
    @Test void noSecretsInEvidence(){
        assertFalse(clean("Example AQ.synthetic_marker").contains("synthetic_marker"));
        assertFalse(clean("Authorization: Bearer testsyntheticvalue").contains("testsyntheticvalue"));
        assertFalse(clean("{\"password\":\"testsyntheticvalue\"}").contains("testsyntheticvalue"));
        assertFalse(clean("api_key=supersecret password: private alice@example.com").contains("supersecret"));
        assertFalse(clean("alice@example.com").contains("@"));
    }
}
