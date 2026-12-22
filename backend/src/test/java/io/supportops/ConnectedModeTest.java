package io.supportops;

import static io.supportops.Domain.*;
import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.*;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.server.ResponseStatusException;

// Boot the actual Google model bean with an inert placeholder. This test never calls it.
@SpringBootTest(properties={
    "spring.datasource.url=jdbc:h2:mem:connected;DB_CLOSE_DELAY=-1","support.demo=false",
    "support.model=google-genai","spring.ai.model.chat=google-genai","spring.ai.google.genai.api-key=test-placeholder-only",
    "support.accounts=operator:ADMIN:$2a$10$.....................................................",
    "support.live=false","support.bridge=","support.repo-allow=","server.address=127.0.0.1",
    "SUPPORT_EVENT_KEYS={\"network\":{\"project\":\"ops\",\"service\":\"Edge\",\"environment\":\"Production\",\"kind\":\"aws\",\"key\":\"01234567890123456789012345678901\"}}"
})
class ConnectedModeTest {
    @Autowired Store store;
    @Autowired Inbound events;
    @Autowired ChatModel chat;
    @Autowired SecurityConfig accounts;

    @Test void configuredModelAndNoDemoAccounts(){
        assertNotNull(chat);
        assertEquals(java.util.Map.of("operator","ADMIN"),accounts.roles);
        assertFalse(store.ids().contains("sandbox"));
    }
    private MockHttpServletRequest alert(String auth,String status){
        var req=new MockHttpServletRequest();
        req.addHeader("Authorization","Bearer "+auth);
        req.setContent(Inbound.bytes("""
            {"detail":{"alarmName":"Gateway unreachable","state":{"value":"%s","reason":"Probe result"}}}
            """.formatted(status)));
        return req;
    }
    @Test void webhookAuthenticationRedeliveryAndRecovery() throws Exception {
        var p=new Project();p.id="ops";p.name="Operations";
        p.services.add(new Service("Edge","Public cloud","Network","AWS"));
        store.create(p,"operator");
        String key="01234567890123456789012345678901";
        assertThrows(ResponseStatusException.class,()->events.receive("network",alert("bad","ALARM")));
        assertTrue(store.get("ops",false).tickets.isEmpty());
        events.receive("network",alert(key,"ALARM"));
        events.receive("network",alert(key,"ALARM"));
        events.receive("network",alert(key,"OK"));
        var saved=store.get("ops",false);
        assertEquals(1,saved.tickets.size());
        var ticket=saved.tickets.getFirst();
        assertEquals("Investigating",ticket.status);
        assertEquals(1,ticket.notes.size());
        assertTrue(ticket.notes.getFirst().text().contains("OK"));
        assertEquals("Production",ticket.environment);
    }
}
