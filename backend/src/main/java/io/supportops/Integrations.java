package io.supportops;

import static io.supportops.Domain.*;
import java.net.*;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import tools.jackson.databind.*;

@Component
class Integrations {
    final Store store;
    final ObjectMapper json;
    final HttpClient client=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    @Value("${support.demo}") boolean demo;
    @Value("${support.harbor:false}") boolean harbor;
    @Value("${support.bridge}") String bridge;
    @Value("${support.live}") boolean live;
    @Value("${support.repo-allow}") String allowed;
    @Value("${GITHUB_READ_TOKEN:}") String gitToken;
    @Value("${OPS_BRIDGE_TOKEN:}") String bridgeToken;

    Integrations(Store store,ObjectMapper json){this.store=store;this.json=json;}
    boolean permitted(String project,String repo){
        return !repo.isBlank() && !Set.of("sundaram04/support-ops-agent","aeravt-verto/verto-platform-v3").contains(repo.toLowerCase(Locale.ROOT)) && repo.matches("[A-Za-z0-9_-]+/[A-Za-z0-9_][A-Za-z0-9_.-]*")
            && Arrays.asList(allowed.split(",")).contains(project+"="+repo);
    }
    boolean canDispatch(Project p,Service s,String stage){
        if(HarborLab.matches(p))return harbor&&!live&&bridge.isBlank()&&HarborLab.eligible(s);
        return demo||(!harbor&&ready(s,stage));
    }
    boolean ready(Service s,String stage){
        return bridge.startsWith("https://") && !bridgeToken.isBlank() && now()-s.observedAt<minutes(15)
            && (stage.equals("DEV")||live) && s.verified;
    }
    JsonNode request(String url,String token,Object payload) throws Exception {
        var b=HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(20))
            .header("Accept","application/json").header("User-Agent","SupportOps/0.1");
        if(!token.isBlank())b.header("Authorization","Bearer "+token);
        if(payload!=null)b.header("Content-Type","application/json").POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(payload)));
        var r=client.send(b.build(),HttpResponse.BodyHandlers.ofInputStream());
        try(var stream=r.body()){
            if(r.statusCode()/100!=2)throw new IllegalStateException("Provider status "+r.statusCode());
            byte[] bytes=stream.readNBytes(8_000_001);
            if(bytes.length>8_000_000)throw new IllegalStateException("Response too large");
            return json.readTree(bytes);
        }
    }
    record Source(String path,String sha,String text){}
    record Snapshot(String commit,List<Source> sources,boolean partial,boolean pending){}
    Snapshot scan(String id,Service s) throws Exception {
        require(permitted(id,s.repo),"Repository is outside the server allowlist.");
        String url="https://api.github.com/repos/"+s.repo;
        String sha=request(url+"/commits/"+s.branch,gitToken,null).path("sha").asString("");
        require(sha.matches("[a-f0-9]{40}"),"Invalid commit.");
        if(sha.equals(s.revision) && s.indexed>0 && !s.syncStatus.equals("Refresh pending") && !s.syncStatus.equals("Indexing"))return null;
        var tree=request(url+"/git/trees/"+sha+"?recursive=1",gitToken,null);
        var sources=new ArrayList<Source>();
        boolean partial=tree.path("truncated").asBoolean(false), pending=false;
        int downloads=0;
        // Reuse previous blobs while bounding each refresh. Continue unfinished commits next cycle.
        var cached=new HashMap<String,Source>();
        store.db.query("select filepath,sha,content from source_files where project=? and repo=?",
            (org.springframework.jdbc.core.RowCallbackHandler) row->{
                var file=new Source(row.getString(1),row.getString(2),row.getString(3));
                cached.put(file.path(),file);
            },id,s.repo);
        for(var f:tree.path("tree")){
            String path=f.path("path").asString(""),hash=f.path("sha").asString("");
            if(!f.path("type").asString("").equals("blob") || !hash.matches("[a-f0-9]{40}") || path.length()>850 ||
                !path.matches("(?i).+\\.(java|kt|ts|tsx|py|go|cs|md|tf|yaml|yml|sql|js|jsx)") ||
                path.matches("(?i).*(credential|private|secret|token|password|vendor/|node_modules/|target/|generated/|dist/|\\.env).*"))continue;
            if(f.path("size").asInt(0)>80_000||sources.size()>=2000){partial=true;continue;}
            var existing=cached.get(path);
            String content;
            if(existing==null||!existing.sha().equals(hash)){
                if(downloads>=100){pending=true;continue;}
                downloads++;
                String coded=request(url+"/git/blobs/"+hash,gitToken,null).path("content").asString("");
                content=clip(clean(new String(Base64.getMimeDecoder().decode(coded),StandardCharsets.UTF_8)).replace("\u0000",""),30000);
            }else content=existing.text();
            sources.add(new Source(path,hash,content));
        }
        return new Snapshot(sha,sources,partial,pending);
    }
    void clear(String id,String repo){
        store.db.update("delete from source_files where project=? and repo=?",id,repo);
    }
    void sync(String id,String service){
        Project initial=store.get(id,false); Service before=initial.service(service);
        if(initial.paused)return;
        if(!before.repo.isBlank()){
            try{
                Snapshot snapshot=scan(id,before);
                store.edit(id,p->{
                    Service s=p.service(service);if(!same(p,s,before))return;
                    if(snapshot!=null){
                        clear(id,s.repo);
                        for(Source file:snapshot.sources())store.db.update("insert into source_files(project,repo,filepath,sha,content) values(?,?,?,?,?)",
                            id,s.repo,file.path(),file.sha(),file.text());
                        s.indexed=snapshot.sources().size();s.revision=snapshot.commit();
                        s.syncStatus=snapshot.pending()?"Indexing":snapshot.partial()?"Partial coverage":"Indexed";
                        store.audit(id,0,"indexer","Repository indexed",s.repo+" / "+s.indexed+" files");
                    }
                    s.syncedAt=now();
                });
            }catch(Exception ex){
                store.edit(id,p->{Service s=p.service(service);if(same(p,s,before)){
                    clear(id,s.repo);s.indexed=0;s.revision="";s.syncStatus="Scan blocked. Check permissions or rate limits.";
                    store.audit(id,0,"indexer","Index unavailable",s.repo);
                }});
            }
        }
        if(!demo && bridge.startsWith("https://")&&!bridgeToken.isBlank()){
            try{
                var reading=request(bridge+"/observe",bridgeToken,Map.of("project",id,"service",service,"provider",before.provider));
                String summary=field(reading.path("summary").asString(""),1200), release=field(reading.path("release").asString(""),120);
                long seen=reading.path("observedAt").asLong(0);
                require(seen<=now()+minutes(1)&&seen>=now()-minutes(15),"Observation is out of date.");
                store.edit(id,p->{Service s=p.service(service);if(same(p,s,before)){
                    s.signal=summary;s.release=release;s.observedAt=seen;
                }});
            }catch(Exception e){
                store.edit(id,p->{Service s=p.service(service);if(same(p,s,before)){s.observedAt=0;s.signal="Monitoring unavailable";}});
            }
        }
    }
    boolean same(Project p,Service s,Service before){
        return !p.paused && s.repo.equals(before.repo) && s.branch.equals(before.branch)&&s.provider.equals(before.provider);
    }
    @Scheduled(initialDelay=10000,fixedDelayString="${support.scan-delay}")
    void refresh(){
        if(demo)return;
        for(String id:store.ids())for(Service s:store.get(id,false).services)sync(id,s.name);
    }
    String context(Project p,Ticket t){
        Service s=p.service(t.service);
        if(!permitted(p.id,s.repo)||s.revision.isBlank()||s.syncStatus.equals("Refresh pending")||now()-s.syncedAt>minutes(30))return "";
        String query=t.title+" "+t.description;
        var files=store.db.query("select filepath,sha,content from source_files where project=? and repo=?",
                (r,i)->new Source(r.getString(1),r.getString(2),r.getString(3)),p.id,s.repo);
        return files.stream().filter(f->Knowledge.overlap(query,f.path()+" "+f.text())>=2)
            .sorted(Comparator.comparingInt((Source f)->Knowledge.overlap(query,f.text())).reversed())
            .limit(3).map(f->f.path()+" @ "+s.revision.substring(0,8)+"\n"+
                f.text().lines().filter(line->Knowledge.overlap(query,line)>0).limit(5).map(line->clip(line,150)).collect(Collectors.joining("\n")))
            .collect(Collectors.joining("\n"));
    }
    record Result(String state,String artifact,String detail){}
    Result execute(Project p,Ticket t,Run r) throws Exception {
        Attempt a=t.last();
        if(HarborLab.matches(p)){
            require(canDispatch(p,p.service(t.service),r.stage),"Local Harbor environment unavailable");
            return HarborLab.run(t,r);
        }
        if(demo)return DemoLab.run(t,r);
        var s=p.service(t.service);
        require(ready(s,r.stage),"Bridge unavailable");
        Map<String,Object> job=new LinkedHashMap<>();
        job.put("project",p.id);job.put("service",t.service);job.put("ticket",t.id);job.put("provider",s.provider);
        job.put("job",r);job.put("candidate",a);job.put("verifiedBy",t.verifiedBy);
        return decode(request(bridge+"/run",bridgeToken,job),r,a);
    }
    Result status(Run r,Attempt a) throws Exception {
        require(!demo && bridge.startsWith("https://") && !bridgeToken.isBlank(),"Missing bridge.");
        return decode(request(bridge+"/runs/"+UUID.fromString(r.id),bridgeToken,null),r,a);
    }
    static Result decode(JsonNode result, Run r, Attempt a){
        require(result.path("runId").asString("").equals(r.id),"Unmatched job result");
        String state=result.path("state").asString(""),artifact=result.path("artifact").asString("");
        if(state.equals("Running"))return new Result(state,r.artifact,"Waiting for the pipeline.");
        require(Set.of("Passed","Failed").contains(state),"Unknown run result");
        if(state.equals("Passed"))require(artifact.matches("sha256:[a-f0-9]{64}") &&
            (r.stage.equals("DEV")||artifact.equals(a.digest)) && result.path("verified").asBoolean(false),"Unverified artifact");
        return new Result(state,artifact,field(result.path("detail").asString(""),800));
    }
}
