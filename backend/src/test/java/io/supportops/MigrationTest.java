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
        assertEquals(1,flyway().migrate().migrationsExecuted);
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
}
