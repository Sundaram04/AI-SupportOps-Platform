package io.supportops;

import static org.junit.jupiter.api.Assertions.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.support.ResourcePropertySource;
import org.springframework.mock.env.MockEnvironment;

class CloudConfigurationTest {
    private static final String TEST_ACCOUNT="operator:ADMIN:$2a$12$"+".".repeat(53);
    private MockEnvironment settings() throws Exception {
        var e=new MockEnvironment().withProperty("DB_URL","jdbc:postgresql://db.example.invalid:5432/test")
            .withProperty("DB_USER","test").withProperty("DB_PASSWORD","test-only")
            .withProperty("SUPPORT_ACCOUNTS",TEST_ACCOUNT);
        for(String name:new String[]{"application-prod.properties","application.properties"})
            e.getPropertySources().addLast(new ResourcePropertySource(new ClassPathResource(name)));
        return e;
    }

    @Test void cloudDefaults() throws Exception {
        var env=settings().withProperty("PORT","11000");
        CloudConfiguration.validate(env);
        assertEquals("11000",env.getProperty("server.port"));
        assertEquals("0.0.0.0",env.getProperty("server.address"));
        assertEquals("true",env.getProperty("server.servlet.session.cookie.http-only"));
        assertEquals("strict",env.getProperty("server.servlet.session.cookie.same-site"));
        assertTrue(env.getProperty("spring.datasource.url").contains("sslmode=verify-full"));
    }

    @Test void rejectsUnsafeOverridesBeforeDatabaseStartup() throws Exception {
        for(String key:new String[]{"spring.flyway.validate-on-migrate","server.servlet.session.cookie.secure",
                "server.servlet.session.cookie.http-only","server.servlet.session.cookie.same-site"}){
            var env=settings().withProperty(key,"false");
            assertThrows(IllegalStateException.class,()->CloudConfiguration.validate(env),key);
        }
        for(String key:new String[]{"support.demo","support.harbor","support.live","ALLOW_LIVE_RELEASES",
                "GITHUB_READ_TOKEN","SUPPORT_EVENT_KEYS","support.repo-allow","OPS_BRIDGE_URL",
                "spring.flyway.baseline-on-migrate","spring.flyway.url"}){
            var env=settings().withProperty(key,"true");
            assertThrows(IllegalStateException.class,()->CloudConfiguration.validate(env),key);
        }
        for(String url:new String[]{"jdbc:h2:mem:demo","jdbc:postgresql://name:password@host/test",
                "jdbc:postgresql://host/test?sslmode=disable",""}){
            var env=settings().withProperty("DB_URL",url);
            assertThrows(IllegalStateException.class,()->CloudConfiguration.validate(env));
        }
        var env=settings().withProperty("DB_PASSWORD","");
        assertThrows(IllegalStateException.class,()->CloudConfiguration.validate(env));
    }

    @Test void invalidCloudAccountsStopBeforeMigrationWithoutLoggingCredentials() throws Exception {
        for(String value:new String[]{"invalid-private-value",TEST_ACCOUNT.replace("12$","10$"),
                TEST_ACCOUNT.replace("ADMIN","REQUESTER"),TEST_ACCOUNT+","+TEST_ACCOUNT,
                TEST_ACCOUNT.replace("$2a$","$2x$"),TEST_ACCOUNT+","}){
            var env=settings().withProperty("SUPPORT_ACCOUNTS",value);
            var error=assertThrows(IllegalStateException.class,()->CloudConfiguration.validate(env));
            assertFalse(error.getMessage().contains(value));
            assertFalse(error.getMessage().contains("$2"));
        }
    }

    @Test void providerMustBeExplicitAndFailuresSanitized() throws Exception {
        var env=settings().withProperty("SUPPORT_MODEL","google-genai");
        assertThrows(IllegalStateException.class,()->CloudConfiguration.validate(env));
        env.setProperty("GEMINI_API_KEY","test-only");
        env.setProperty("GEMINI_MODEL","gemini-3.5-flash-lite");
        CloudConfiguration.validate(env);
        String reason=Intelligence.failureReason(new ExecutionException(
            new com.google.genai.errors.ApiException(429,"RESOURCE_EXHAUSTED","private diagnostic")));
        assertTrue(reason.contains("quota"));
        assertFalse(reason.contains("private"));
        assertTrue(Intelligence.failureReason(new TimeoutException()).contains("timed out"));
        assertFalse(Intelligence.failureReason(new IllegalArgumentException("private")).contains("private"));
    }

    @Test void loginBudgetResets(){
        var limit=new SecurityConfig.LoginLimit();
        long start=System.nanoTime();
        for(int i=0;i<40;i++)assertTrue(limit.allow(start));
        assertFalse(limit.allow(start));
        assertTrue(limit.allow(start+TimeUnit.MINUTES.toNanos(1)));
    }
}
