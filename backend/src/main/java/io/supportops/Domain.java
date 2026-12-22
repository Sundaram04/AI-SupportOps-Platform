package io.supportops;

import java.util.*;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

final class Domain {
    static final List<String> CATEGORIES=List.of("Public cloud","Private cloud","DevOps","Development","Production support");
    static final List<String> ENVIRONMENTS=List.of("DEV","QA","Staging","Production");
    static final Set<String> PRIORITIES=Set.of("P1","P2","P3","P4");
    static final int LIMIT=3;
    static long now(){return System.currentTimeMillis();}
    static long minutes(int n){return n*60_000L;}
    static void require(boolean ok,String reason){if(!ok) throw new ResponseStatusException(HttpStatus.CONFLICT,reason);}
    static void allow(boolean ok){if(!ok) throw new ResponseStatusException(HttpStatus.FORBIDDEN,"You do not have access to this action.");}
    static String clean(String s){
        if(s==null) return "";
        return s.replaceAll("(?is)-----BEGIN [^-]+-----.*?-----END [^-]+-----","[private data removed]")
            .replaceAll("(?i)(bearer|basic)\\s+[^\\s,;]+","$1 [redacted]")
            .replaceAll("(?i)(password|api[_-]?key|access[_-]?token|secret|authorization)([\"' :=\\t]+)([^\\s,;\"']+)","$1$2[redacted]")
            .replaceAll("(?i)\\b(gh[pousr]_|github_pat_|AIza|AQ\\.|sk-)[a-zA-Z0-9_-]{12,}","[redacted]")
            .replaceAll("[\\w.+-]+@[\\w.-]+\\.[a-zA-Z]{2,}","[email removed]").strip();
    }
    static String field(String s,int max){
        String value=clean(s);
        require(!value.isBlank() && value.length()<=max,"A required value is missing or exceeds "+max+" characters.");
        return value;
    }
    static String clip(String text,int max){return text.substring(0,Math.min(text.length(),max));}
    static class Project {
        public String name="", id="";
        public boolean paused,modelAccess;
        public int nextId=1041,modelLimit=20;
        public Set<String> members=new LinkedHashSet<>();
        public List<Service> services=new ArrayList<>();
        public List<Ticket> tickets=new ArrayList<>();
        public List<Lesson> lessons=new ArrayList<>();
        Service service(String name){return services.stream().filter(s->s.name.equals(name)).findFirst().orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Service not found"));}
        Ticket ticket(int id){return tickets.stream().filter(t->t.id==id).findFirst().orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Ticket not found"));}
    }
    static class Service {
        public String alert="";
        public long alertAt;
        public String name="", category="",team="",channel="",backup="",backupChannel="",repo="",branch="main",revision="",syncStatus="Not connected",provider="Local",release="",signal="";
        public int ackMinutes=30,indexed;
        public boolean verified;
        public long syncedAt,observedAt;
        public Service(){}
        Service(String name,String category,String team,String provider) {
            this.name=name;this.category=category;this.team=team;this.provider=provider;
            channel="Help desk / "+team;backup="Operations Duty Desk";backupChannel="Help desk / Duty support";verified=true;release="R42";
        }
    }
    static class Ticket {
        public int id,modelCalls;
        public String title="",description="",service="",environment="",category="",priority="",owner="",requester="",status="Investigating",
            summary="",evidence="",hypothesis="",reason="",resolution="",resolvedBy="",release="",handoff="",contact="",backup="",verifiedBy="";
        public long createdAt,updatedAt,dueAt,ackDue,acceptedAt,closedAt;
        public Integer parent;
        public List<Attempt> attempts=new ArrayList<>();
        public List<Note> notes=new ArrayList<>();
        public List<Run> runs=new ArrayList<>();
        Attempt last(){require(!attempts.isEmpty(),"No active solution."); return attempts.getLast();}
        boolean has(String... allowed){return List.of(allowed).contains(status);}
        boolean urgent(){return priority.equals("P1")||sensitive();}
        boolean sensitive(){return Pattern.compile("(?i)(data (leak|breach|exposure)|credential leak|security incident|unauthori[sz]ed access|exposed secret)").matcher(title+" "+description).find();}
    }
    static class Attempt {
        public int number;
        public String kind="",action="",diff="",test="",risk="",rollback="",author="",devApprover="",prodApprover="",digest="",source="",outcome="Pending",model="";
        public long createdAt,devTime,prodTime;
    }
    static class Run {
        public String id=UUID.randomUUID().toString(),stage="",state="Queued",detail="",artifact="",actor="",base="";
        public long started=now(),ended;
        public int attempt;
    }
    record Note(String actor,String text,long at){}
    static class Lesson {
        public int ticket,version;
        public String service="",release="",title="",fix="",owner="",status="Draft",reviewer="",proof="";
        public long expires;
    }
    record Actor(String name,String role){
        boolean is(String... roles){return List.of(roles).contains(role);}
        boolean manages(Project p){return is("ADMIN") || p.members.contains(name);}
    }
    record Audit(long id,int ticket,String actor,String action,String detail,long at){}
}
