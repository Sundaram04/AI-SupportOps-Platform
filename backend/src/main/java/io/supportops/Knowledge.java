package io.supportops;

import static io.supportops.Domain.*;
import java.util.*;
import org.springframework.stereotype.Component;

@Component
class Knowledge {
    static Set<String> words(String text){
        Set<String> tokens=new LinkedHashSet<>();
        for(String word:text.toLowerCase(Locale.ROOT).split("[^a-z0-9]+"))
            if(word.length()>2 && !Set.of("and","the","for","after","with","from","that","this","not","when","are","was","our","its").contains(word))tokens.add(word);
        return tokens;
    }
    static int overlap(String left,String right){
        var a=words(left);a.retainAll(words(right));return a.size();
    }
    Optional<Lesson> match(Project p,Ticket t){
        if(t.release.isBlank()||t.sensitive())return Optional.empty();
        return p.lessons.stream().filter(l->l.status.equals("Published") && l.expires>now() && l.ticket!=t.id
            && l.service.equals(t.service) && l.release.equals(t.release) && overlap(t.title+" "+t.description,l.title)>=2)
            .filter(l->t.attempts.stream().noneMatch(a->a.action.equals(l.fix)))
            .max(Comparator.comparingInt(l->overlap(t.title+" "+t.description,l.title)));
    }
    void draft(Project p,Ticket t,Actor actor){
        if(t.sensitive())return;
        require(!t.resolution.isBlank(),"Record the verified repair.");
        Lesson l=new Lesson();l.ticket=t.id;l.title=t.title;l.service=t.service;l.release=t.release;
        l.fix=clean(t.resolution);l.owner=t.resolvedBy.isBlank()?actor.name():t.resolvedBy;
        l.version=(int)p.lessons.stream().filter(v->v.ticket==t.id).count()+1;
        p.lessons.addFirst(l);
    }
    void review(Project p,int id,int version,Actor actor,String op,String proof){
        allow(actor.is("ADMIN","SUPPORT","TESTER"));
        Lesson l=p.lessons.stream().filter(x->x.ticket==id && x.version==version).findFirst().orElseThrow();
        if(op.equals("publish")){
            allow(!actor.name().equals(l.owner));
            require(l.status.equals("Draft") && p.ticket(id).has("Closed"),"Only a confirmed, closed case can be published.");
            require(!l.release.isBlank() && l.release.equals(p.service(l.service).release),"Verify the matching service release first.");
            l.proof=field(proof,1000);l.reviewer=actor.name();l.expires=now()+minutes(90*1440);l.status="Published";
        }else{require(op.equals("withdraw"),"Invalid decision.");l.status="Suspended";}
    }
}
