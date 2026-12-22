package io.supportops;

import static org.junit.jupiter.api.Assertions.*;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.FlywayException;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

// Fast compatibility checks. The TLS PostgreSQL and container checks live in testing/cloud.mjs.
class MigrationTest {
    private final DriverManagerDataSource database=new DriverManagerDataSource(
        "jdbc:h2:mem:"+UUID.randomUUID()+";MODE=PostgreSQL;DB_CLOSE_DELAY=-1","sa","");
    private final JdbcTemplate jdbc=new JdbcTemplate(database);

    private Flyway flyway(){
        return Flyway.configure().dataSource(database).cleanDisabled(true)
            .baselineOnMigrate(false).validateOnMigrate(true).load();
    }

    @Test void migratesOnceAndKeepsRecords(){
        assertEquals(2,flyway().migrate().migrationsExecuted);
        jdbc.update("insert into workspaces(id,payload) values('sample','{}')");
        jdbc.update("insert into activity(project,ticket,actor,occurred,action,detail) values('sample',1,'qa',1,'test','evidence')");
        assertEquals(0,flyway().migrate().migrationsExecuted);
        assertEquals("evidence",jdbc.queryForObject("select detail from activity where project='sample'",String.class));
        assertThrows(FlywayException.class,()->flyway().clean());
    }

    @Test void refusesNonemptyUnversionedDatabase(){
        jdbc.execute("create table existing_data(id integer primary key)");
        jdbc.update("insert into existing_data values(1)");
        assertThrows(FlywayException.class,()->flyway().migrate());
        assertEquals(1,jdbc.queryForObject("select count(*) from existing_data",Integer.class));
    }

    @Test void upgradesV1WithoutChangingExistingWorkspacesAndRotatesOnlyThePublicLogin(){
        Flyway.configure().dataSource(database).target("1").load().migrate();
        jdbc.update("insert into workspaces(id,payload) values('private','untouched')");
        assertEquals(1,flyway().migrate().migrationsExecuted);
        var first=new EvaluatorAccount(jdbc);
        var login=first.publicLogin();
        var encoder=new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder();
        var hash=jdbc.queryForObject("select password_hash from evaluator_account",String.class);
        assertEquals("evaluator",login.get("username"));
        assertEquals(20,login.get("password").length());
        assertTrue(hash.startsWith("$2a$12$") && encoder.matches(login.get("password"),hash));
        assertEquals("{bcrypt}"+hash,first.user().getPassword());
        assertEquals(java.util.Set.of("ROLE_AUDITOR","EVALUATOR"),first.user().getAuthorities().stream()
                .map(a->a.getAuthority()).collect(java.util.stream.Collectors.toSet()));
        var second=new EvaluatorAccount(jdbc);
        assertFalse(encoder.matches(login.get("password"),second.user().getPassword().substring(8)));
        assertEquals(1,jdbc.queryForObject("select count(*) from evaluator_account",Integer.class));
        assertEquals("untouched",jdbc.queryForObject("select payload from workspaces",String.class));
        assertThrows(org.springframework.dao.DataIntegrityViolationException.class,
                ()->jdbc.update("update evaluator_account set account_role='ADMIN'"));
    }

    @Test void previewHasNoStoredWorkspacesMembersOrSharedVisitorChanges(){
        var first=(Domain.Project)EvaluatorWorkspace.view().get("project");
        first.tickets.clear();
        var second=(Domain.Project)EvaluatorWorkspace.view().get("project");
        assertEquals(5,second.tickets.size());
        assertTrue(second.members.isEmpty() && !second.modelAccess);
        assertTrue(second.services.stream().allMatch(s->s.repo.isEmpty()));
    }
}
