package io.supportops;

import java.util.List;
import org.springframework.beans.factory.config.BeanFactoryPostProcessor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;

@Configuration(proxyBeanMethods=false)
@Profile("prod")
class CloudConfiguration {
    // Check effective settings before Flyway or the application can contact a database.
    @Bean
    static BeanFactoryPostProcessor cloudGuard(Environment env){
        return factory -> validate(env);
    }

    static void validate(Environment env){
        for(String key:List.of("DB_URL","DB_USER","DB_PASSWORD","SUPPORT_ACCOUNTS")){
            if(env.getProperty(key,"").isBlank())throw new IllegalStateException("Missing required setting "+key);
        }
        SecurityConfig.parseAccounts(env.getRequiredProperty("support.accounts"),true,ignored->{});
        String url=env.getRequiredProperty("DB_URL");
        if(!url.matches("jdbc:postgresql://[a-zA-Z0-9.-]+(?::[0-9]{1,5})?/[a-zA-Z0-9_-]+")
            || !env.getRequiredProperty("spring.datasource.url").equals(url+
                 "?sslmode=verify-full&sslfactory=org.postgresql.ssl.DefaultJavaSSLFactory&connectTimeout=10&socketTimeout=45")
            || env.containsProperty("spring.flyway.url") || !"never".equals(env.getProperty("spring.sql.init.mode"))
            || !env.getProperty("spring.flyway.enabled",Boolean.class,false)
            || !env.getProperty("spring.flyway.validate-on-migrate",Boolean.class,false)
            || !env.getProperty("spring.flyway.clean-disabled",Boolean.class,false)
            || env.getProperty("spring.flyway.baseline-on-migrate",Boolean.class,true))
            throw new IllegalStateException("Use the dedicated PostgreSQL JDBC URL without credentials or parameters and keep migration safeguards enabled.");
        for(String key:List.of("support.demo","support.harbor","support.live","ALLOW_LIVE_RELEASES")){
            if(env.getProperty(key,Boolean.class,false))throw new IllegalStateException("Unsafe production setting: "+key);
        }
        for(String key:List.of("support.bridge","support.repo-allow","OPS_BRIDGE_URL","OPS_BRIDGE_TOKEN",
                                "SUPPORT_REPOSITORIES","SUPPORT_EVENT_KEYS","GITHUB_READ_TOKEN")){
            if(!env.getProperty(key,"").isBlank())throw new IllegalStateException("External integrations are disabled: "+key);
        }
        if(!env.getProperty("server.servlet.session.cookie.secure",Boolean.class,false)
            || !env.getProperty("server.servlet.session.cookie.http-only",Boolean.class,false)
            || !"strict".equalsIgnoreCase(env.getProperty("server.servlet.session.cookie.same-site")))
            throw new IllegalStateException("Secure cookies are mandatory.");
        String model=env.getRequiredProperty("support.model");
        if(!model.equals(env.getRequiredProperty("spring.ai.model.chat")) ||
           !(model.equals("none") || model.equals("google-genai") &&
             !env.getProperty("GEMINI_API_KEY","").isBlank() &&
             env.getProperty("GEMINI_MODEL","").matches("gemini-[a-z0-9.-]+")))
            throw new IllegalStateException("Configure the Gemini model and server key together or disable model access.");
    }
}
