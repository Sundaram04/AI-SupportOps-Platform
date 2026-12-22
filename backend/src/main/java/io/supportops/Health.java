package io.supportops;

import org.springframework.boot.availability.ApplicationAvailability;
import org.springframework.boot.availability.ReadinessState;
import org.springframework.dao.DataAccessException;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class Health {
    private final ApplicationAvailability availability;
    private final JdbcTemplate db;

    Health(ApplicationAvailability availability,JdbcTemplate db){
        this.availability=availability;
        this.db=db;
    }

    @GetMapping("/healthz")
    ResponseEntity<String> ready(){
        if(availability.getReadinessState()==ReadinessState.ACCEPTING_TRAFFIC){
            try {
                Integer count=db.queryForObject("select count(*) from instance_mode where singleton=1",Integer.class);
                if(Integer.valueOf(1).equals(count))return ResponseEntity.ok("UP");
            } catch(DataAccessException ignored){
                // Public responses must not contain connection or provider details.
            }
        }
        return ResponseEntity.status(503).body("DOWN");
    }
}
