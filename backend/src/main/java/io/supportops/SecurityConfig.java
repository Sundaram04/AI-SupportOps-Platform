package io.supportops;

import java.util.*;
import org.springframework.boot.sql.init.dependency.DependsOnDatabaseInitialization;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpMethod;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.context.annotation.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.userdetails.*;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.*;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.filter.OncePerRequestFilter;
import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.IOException;

@Configuration
@RestController
class SecurityConfig {
    @Value("${support.demo}") boolean demo;
    @Value("${support.harbor:false}") boolean harbor;
    @Value("${support.org}") String org;
    @Value("${support.accounts}") String accounts;
    private EvaluatorAccount evaluator;

    static final List<String> ROLES = List.of("ADMIN","SUPPORT","REQUESTER","TESTER","RELEASE","AUDITOR");
    final Map<String,String> roles = new LinkedHashMap<>();

    // Validate the same account syntax at preflight and when building the login service.
    // Keep hash values out of exceptions and out of the session's identity directory.
    static void parseAccounts(String value,boolean prod,java.util.function.Consumer<String[]> register){
        var names=new HashSet<String>();
        boolean admin=false;
        for(String spec:value.split(",",-1)){
            String[] fields=spec.trim().split(":",3);
            if(fields.length!=3 || !fields[0].matches("[a-z0-9._-]{1,40}") || !names.add(fields[0])
                    || !ROLES.contains(fields[1]) || !fields[2].matches("\\$2[aby]\\$(0[4-9]|[12][0-9]|3[01])\\$[./A-Za-z0-9]{53}")
                    || prod && Integer.parseInt(fields[2].substring(4,6))<12)
                throw new IllegalStateException("Check SUPPORT_ACCOUNTS names, roles and bcrypt hashes. Production requires cost 12 or higher.");
            admin|=fields[1].equals("ADMIN");
            register.accept(fields);
        }
        if(!admin)throw new IllegalStateException("One administrator is required");
    }

    @Bean
    @DependsOnDatabaseInitialization
    UserDetailsService users(JdbcTemplate db,Environment env,@Value("${server.address}") String address, @Value("${support.live}") boolean live,
                             @Value("${support.bridge}") String bridge, @Value("${support.repo-allow}") String repos) {
        if (harbor && (!"127.0.0.1".equals(address) || demo || live || !bridge.isBlank() || !repos.isBlank()))
            throw new IllegalStateException("Harbor requires a loopback-only pilot.");
        var users = new InMemoryUserDetailsManager();
        if (demo) {
            if (!"127.0.0.1".equals(address) || live || !bridge.isBlank() || !repos.isBlank())
                throw new IllegalStateException("Demo requires loopback and disabled external infrastructure.");
            for (String role : ROLES) {
                String name = role.toLowerCase(Locale.ROOT);
                users.createUser(User.withUsername(name).password("{noop}local-demo").authorities("ROLE_"+role,"WORKSPACE").build());
                roles.put(name,role);
            }
        } else {
            parseAccounts(accounts,false,fields->{
                users.createUser(User.withUsername(fields[0]).password("{bcrypt}"+fields[2]).authorities("ROLE_"+fields[1],"WORKSPACE").build());
                roles.put(fields[0],fields[1]);
            });
        }
        if(env.matchesProfiles("prod") && env.getProperty("support.evaluator.enabled",Boolean.class,false)){
            if(roles.containsKey(EvaluatorAccount.NAME))throw new IllegalStateException("The evaluator login name is reserved.");
            evaluator=new EvaluatorAccount(db);
            // Keep this identity out of the assignable project membership directory.
            return username -> EvaluatorAccount.NAME.equals(username) ? evaluator.user() : users.loadUserByUsername(username);
        }
        return users;
    }

    @Bean
    SecurityFilterChain security(HttpSecurity http,org.springframework.core.env.Environment env) throws Exception {
        if(env.matchesProfiles("prod")){
            http.addFilterBefore(new LoginLimit(),UsernamePasswordAuthenticationFilter.class);
            http.authorizeHttpRequests(r->r.requestMatchers("/api/inbound/*").denyAll());
        }
        return http.csrf(c->c.ignoringRequestMatchers("/api/inbound/*"))
            .authorizeHttpRequests(r->r.requestMatchers("/healthz","/api/session","/api/login","/api/inbound/*").permitAll()
                .requestMatchers(HttpMethod.GET,"/api/evaluator").hasAuthority("EVALUATOR")
                .requestMatchers("/api/**").hasAuthority("WORKSPACE").anyRequest().permitAll())
            .formLogin(f->f.loginProcessingUrl("/api/login")
                .successHandler((req,res,auth)->res.setStatus(204))
                .failureHandler((req,res,e)->res.sendError(401)))
            .logout(l->l.logoutUrl("/api/logout").logoutSuccessHandler((req,res,auth)->res.setStatus(204)))
            .exceptionHandling(e->e.authenticationEntryPoint((req,res,ex)->res.sendError(401)))
            .headers(h->h.contentSecurityPolicy(c->c.policyDirectives("default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'")))
            .build();
    }

    // Single small instance. Bound total bcrypt work without trusting client-supplied proxy headers.
    static final class LoginLimit extends OncePerRequestFilter {
        private long window=System.nanoTime();
        private int used;
        synchronized boolean allow(long now){
            if(now-window>=60_000_000_000L){window=now;used=0;}
            return ++used<=40;
        }
        @Override
        protected void doFilterInternal(HttpServletRequest req,HttpServletResponse res,FilterChain chain)
                throws IOException,ServletException {
            if("POST".equals(req.getMethod()) && "/api/login".equals(req.getServletPath()) && !allow(System.nanoTime())){
                res.setHeader("Retry-After","60");
                res.setStatus(429);
                return;
            }
            chain.doFilter(req,res);
        }
    }

    @GetMapping("/api/evaluator")
    Map<String,Object> preview() {
        return EvaluatorWorkspace.view();
    }

    @GetMapping("/api/session")
    Map<String,Object> session(Authentication auth, CsrfToken csrf) {
        String user = auth==null?"":auth.getName();
        boolean preview=evaluator!=null && EvaluatorAccount.NAME.equals(user);
        var result=new LinkedHashMap<String,Object>();
        result.put("username",user);
        result.put("role",preview?"AUDITOR":roles.getOrDefault(user,""));
        result.put("evaluator",preview);
        result.put("demo",demo);
        result.put("org",preview?"SupportOps":org);
        result.put("harbor",harbor);
        result.put("csrf",csrf.getToken());
        result.put("accounts",demo || "ADMIN".equals(roles.get(user)) ? roles : Map.of());
        if(auth==null && evaluator!=null)result.put("demoAccess",evaluator.publicLogin());
        return result;
    }
}
