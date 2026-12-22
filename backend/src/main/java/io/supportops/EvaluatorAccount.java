package io.supportops;

import java.security.SecureRandom;
import java.util.Base64;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

// Intentionally public sign-in hint for a single-instance, read-only preview.
// Rotate at process start. Never persist the display value or add it to the user directory.
final class EvaluatorAccount {
    static final String NAME="evaluator";
    private final String password;
    private final JdbcTemplate db;

    EvaluatorAccount(JdbcTemplate db) {
        this.db=db;
        byte[] bytes=new byte[15];
        new SecureRandom().nextBytes(bytes);
        password=Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        String hash=new BCryptPasswordEncoder(12).encode(password);
        if(db.update("update evaluator_account set password_hash=? where username=?",hash,NAME)==0)
            db.update("insert into evaluator_account(username,account_role,password_hash) values(?,'AUDITOR',?)",NAME,hash);
    }

    UserDetails user() {
        String hash=db.queryForObject("select password_hash from evaluator_account where username=? and account_role='AUDITOR'",String.class,NAME);
        return User.withUsername(NAME).password("{bcrypt}"+hash).authorities("ROLE_AUDITOR","EVALUATOR").build();
    }

    Map<String,String> publicLogin() {
        return Map.of("username",NAME,"password",password);
    }
}
