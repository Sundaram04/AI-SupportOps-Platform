package io.supportops;

import static io.supportops.Domain.*;
import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest(properties={"spring.datasource.url=jdbc:h2:mem:harbor;DB_CLOSE_DELAY=-1",
    "support.demo=false","support.harbor=true","support.live=false","support.repo-allow=","support.bridge=",
    "server.address=127.0.0.1","support.model=google-genai","spring.ai.model.chat=google-genai",
    "spring.ai.google.genai.api-key=local-placeholder-only","SUPPORT_EVENT_KEYS={}",
    "support.accounts=pilot.admin:ADMIN:$2a$10$....................................................."})
class HarborLabTest {
    @Autowired Store store;
    @Autowired Workflow workflow;

    @Test void firstBootIsIdempotentAndModelIsScoped() {
        HarborLab.seed(store,workflow);
        var p=store.get(HarborLab.ID,false);
        assertEquals(1,p.tickets.size());
        assertEquals("pilot.requester",p.tickets.getFirst().requester);
        assertEquals(7,p.services.size());
        assertTrue(workflow.ai.enabled(p));
        assertFalse(workflow.ai.enabled(new Project()));
        assertTrue(workflow.integrations.canDispatch(p,p.service(HarborLab.SERVICE),"Production"));
        assertFalse(workflow.integrations.canDispatch(p,p.service("Storefront"),"DEV"));
        assertFalse(workflow.integrations.live);
    }
    private static Ticket fixture(){
        var t=new Ticket();
        var a=new Attempt();
        a.diff="--- a/config/gateway.properties\n+++ b/config/gateway.properties\n@@ -1,1 +1,1 @@\n-readiness=/obsolete\n+readiness=/readyz";
        t.attempts.add(a);
        return t;
    }
    @Test void diffIsLimitedToOneLineAndOneFile() throws Exception {
        var t=fixture();var r=new Run();r.stage="DEV";
        String good=t.last().diff;
        for(var diff:new String[]{good+"\n+something=else",good.replace("gateway","secret"),good.replace("/readyz","/elsewhere"),"@@",good.replace("-1,1","-1,8")}){
            t.last().diff=diff;
            assertEquals("Failed",HarborLab.run(t,r).state());
        }
        t.last().diff=good;t.title="[fail-dev]";
        assertEquals("Failed",HarborLab.run(t,r).state());
    }
    @Test void onlyValidatedArtifactCanBeSimulated() throws Exception {
        var t=fixture();var r=new Run();r.stage="DEV";
        var result=HarborLab.run(t,r);
        assertEquals("Passed",result.state());
        t.last().digest=result.artifact();r.stage="Production";
        assertThrows(org.springframework.web.server.ResponseStatusException.class,()->HarborLab.run(t,r));
        r.artifact=t.last().digest;
        assertEquals("Passed",HarborLab.run(t,r).state());
        t.title="[fail-prod]";
        assertEquals("Failed",HarborLab.run(t,r).state());
        r.stage="Rollback";
        assertEquals("Passed",HarborLab.run(t,r).state());
    }
}
