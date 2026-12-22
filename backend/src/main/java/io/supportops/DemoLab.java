package io.supportops;

import static io.supportops.Domain.*;
import java.util.*;
import java.security.MessageDigest;
import java.nio.charset.StandardCharsets;

// The lab accepts only one known configuration edit against a fresh synthetic fixture.
// No model-generated program, shell command or filesystem path is ever executed.
final class DemoLab {
    record Fixture(String key, String before, String expected) {
        String diff(){
            String path="lab/"+key+".properties";
            return "--- a/"+path+"\n+++ b/"+path+"\n@@ -1 +1 @@\n-"+key+"="+before+"\n+"+key+"="+expected;
        }
        boolean probe(Map<String,String> config){
            return expected.equals(config.get(key)) && "enabled".equals(config.get("control"));
        }
    }
    static final List<List<Fixture>> CASES=List.of(
        List.of(new Fixture("backendHealth","/legacy","/health"),new Fixture("targetPort","8090","8080")),
        List.of(new Fixture("placement","retired","balanced"),new Fixture("pool","full","available")),
        List.of(new Fixture("imageRevision","unverified","verified-v21"),new Fixture("cacheKey","old","lock-v2-java21")),
        List.of(new Fixture("featureProfile","experimental","stable"),new Fixture("reuseResponses","false","true")),
        List.of(new Fixture("readiness","/up","/ready"),new Fixture("upstreamPort","8081","8080"))
    );
    static Fixture fixture(String category,int index){return CASES.get(CATEGORIES.indexOf(category)).get(index);}
    static Integrations.Result run(Ticket t,Run r) throws Exception {
        if(!r.stage.equals("DEV")){
            if(r.stage.equals("Production")&&t.title.contains("[fail-prod]"))
                return new Integrations.Result("Failed",r.artifact,"Simulated canary exceeded its error threshold. Rollout stopped.");
            return new Integrations.Result("Passed",r.artifact,r.stage.equals("Production")?
                "Simulated canary and health checks passed. No live system was changed.":
                "Simulated recovery restored the previous release.");
        }
        Attempt a=t.last();
        Optional<Fixture> match=CASES.get(CATEGORIES.indexOf(t.category)).stream().filter(f->f.diff().equals(a.diff)).findFirst();
        if(match.isEmpty())return new Integrations.Result("Failed","","Only approved local fixture diffs can run in the demo lab.");
        Fixture f=match.get();
        var config=new TreeMap<>(Map.of(f.key(),f.before(),"control","enabled"));
        boolean reproduced=!f.probe(config);
        String[] lines=a.diff.split("\n");
        boolean applied=config.replace(f.key(),f.before(),lines[4].split("=",2)[1]);
        if(t.title.contains("[fail-dev]"))config.put("control","disabled");
        String payload=a.source+"\n"+t.service+"\n"+config;
        String digest="sha256:"+HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(payload.getBytes(StandardCharsets.UTF_8)));
        if(!reproduced||!applied||!f.probe(config))return new Integrations.Result("Failed",digest,"Local fixture regression failed for "+f.key()+".");
        return new Integrations.Result("Passed",digest,"Isolated demo fixture reproduced the fault. Applied "+f.key()+"="+config.get(f.key())+
            ". Target and control checks passed. Verify the result manually.");
    }
}
