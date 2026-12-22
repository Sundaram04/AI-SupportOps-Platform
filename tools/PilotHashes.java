import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import org.springframework.security.crypto.bcrypt.BCrypt;

// Local bootstrap helper. Its caller passes generated passwords over stdin, and captures only bcrypt hashes.
class PilotHashes {
    public static void main(String[] args) throws Exception {
        try (var input = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.US_ASCII))) {
            String line;
            while ((line = input.readLine()) != null) {
                if (!line.matches("[A-Za-z0-9_-]{43}")) throw new IllegalArgumentException("Expected a generated password.");
                System.out.println(BCrypt.hashpw(line, BCrypt.gensalt(12)));
            }
        }
    }
}
