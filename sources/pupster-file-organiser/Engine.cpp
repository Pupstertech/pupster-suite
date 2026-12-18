#include "Engine.hpp"
#include <algorithm>
#include <array>
#include <cerrno>
#include <chrono>
#include <cstring>
#include <fcntl.h>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <map>
#include <memory>
#include <random>
#include <set>
#include <sstream>
#include <sys/file.h>
#include <sys/stat.h>
#include <unistd.h>
#ifdef __APPLE__
#include <CommonCrypto/CommonDigest.h>
#include <stdio.h>
#else
#include <cstdint>
#include <sys/syscall.h>
#include <linux/fs.h>
namespace {
struct SHA256_CTX {
    uint32_t state[8];
    uint64_t bitlen;
    unsigned char data[64];
    size_t datalen;
};
static inline uint32_t pfo_rotr(uint32_t x, uint32_t n) { return (x >> n) | (x << (32 - n)); }
static void pfo_sha256_transform(SHA256_CTX *ctx, const unsigned char data[]) {
    static const uint32_t k[64] = {
        0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
        0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
        0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
        0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
        0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
        0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
        0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
        0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
    };
    uint32_t m[64];
    for (int i = 0, j = 0; i < 16; ++i, j += 4)
        m[i] = (uint32_t(data[j]) << 24) | (uint32_t(data[j+1]) << 16) | (uint32_t(data[j+2]) << 8) | uint32_t(data[j+3]);
    for (int i = 16; i < 64; ++i) {
        uint32_t s0 = pfo_rotr(m[i-15], 7) ^ pfo_rotr(m[i-15], 18) ^ (m[i-15] >> 3);
        uint32_t s1 = pfo_rotr(m[i-2], 17) ^ pfo_rotr(m[i-2], 19) ^ (m[i-2] >> 10);
        m[i] = m[i-16] + s0 + m[i-7] + s1;
    }
    uint32_t a=ctx->state[0],b=ctx->state[1],c=ctx->state[2],d=ctx->state[3],e=ctx->state[4],f=ctx->state[5],g=ctx->state[6],h=ctx->state[7];
    for (int i = 0; i < 64; ++i) {
        uint32_t S1 = pfo_rotr(e, 6) ^ pfo_rotr(e, 11) ^ pfo_rotr(e, 25);
        uint32_t ch = (e & f) ^ ((~e) & g);
        uint32_t t1 = h + S1 + ch + k[i] + m[i];
        uint32_t S0 = pfo_rotr(a, 2) ^ pfo_rotr(a, 13) ^ pfo_rotr(a, 22);
        uint32_t maj = (a & b) ^ (a & c) ^ (b & c);
        uint32_t t2 = S0 + maj;
        h = g; g = f; f = e; e = d + t1; d = c; c = b; b = a; a = t1 + t2;
    }
    ctx->state[0]+=a; ctx->state[1]+=b; ctx->state[2]+=c; ctx->state[3]+=d;
    ctx->state[4]+=e; ctx->state[5]+=f; ctx->state[6]+=g; ctx->state[7]+=h;
}
static void SHA256_Init(SHA256_CTX *ctx) {
    ctx->datalen = 0; ctx->bitlen = 0;
    ctx->state[0]=0x6a09e667; ctx->state[1]=0xbb67ae85; ctx->state[2]=0x3c6ef372; ctx->state[3]=0xa54ff53a;
    ctx->state[4]=0x510e527f; ctx->state[5]=0x9b05688c; ctx->state[6]=0x1f83d9ab; ctx->state[7]=0x5be0cd19;
}
static void SHA256_Update(SHA256_CTX *ctx, const unsigned char *data, size_t len) {
    for (size_t i = 0; i < len; ++i) {
        ctx->data[ctx->datalen++] = data[i];
        if (ctx->datalen == 64) { pfo_sha256_transform(ctx, ctx->data); ctx->bitlen += 512; ctx->datalen = 0; }
    }
}
static void SHA256_Final(unsigned char hash[32], SHA256_CTX *ctx) {
    size_t i = ctx->datalen;
    if (ctx->datalen < 56) { ctx->data[i++] = 0x80; while (i < 56) ctx->data[i++] = 0x00; }
    else { ctx->data[i++] = 0x80; while (i < 64) ctx->data[i++] = 0x00; pfo_sha256_transform(ctx, ctx->data); std::memset(ctx->data, 0, 56); }
    ctx->bitlen += ctx->datalen * 8;
    for (int j = 0; j < 8; ++j) ctx->data[63 - j] = static_cast<unsigned char>((ctx->bitlen >> (j * 8)) & 0xff);
    pfo_sha256_transform(ctx, ctx->data);
    for (int j = 0; j < 4; ++j) for (int s = 0; s < 8; ++s) hash[j + s*4] = static_cast<unsigned char>((ctx->state[s] >> (24 - j*8)) & 0xff);
}
}
#endif
namespace pfo {
namespace {
const std::vector<std::string> categories={"Photos","Documents","Videos","Music","Archives","Other"};
std::string lower(std::string s) { for(char &c:s) if(c>='A'&&c<='Z')c+=32;return s; }
std::set<std::string> words(const std::string&s) { std::istringstream in(s);std::set<std::string> result;std::string word;while(in>>word)result.insert(word);return result; }
const auto excluded=[] {auto s=words("applications system library bin sbin usr dev private cores .pupster-history .git .svn node_modules .venv venv windows programdata appdata recovery $recycle.bin $windows.~bt");s.insert("program files");s.insert("program files (x86)");s.insert("system volume information");return s;}();
const auto protectedExt=words(".exe .dll .sys .msi .msp .com .scr .lnk .url .bat .cmd .ps1 .sh .command .dmg .pkg .vhd .vhdx .vmdk .vdi .qcow2 .pst .ost .db .sqlite .sqlite3");
const auto packages=words(".app .bundle .framework .photoslibrary .photolibrary .musiclibrary .imovielibrary .band .logicx .pages .numbers .key");
const std::map<std::string,std::string> types=[] {
    std::map<std::string,std::string> d;
    for(auto pair:std::vector<std::pair<std::string,std::string>>{
      {"Photos","jpg jpeg jpe png gif bmp tif tiff webp heic heif avif raw cr2 cr3 nef arw dng orf rw2 raf pef svg ico psd xcf afphoto"},
      {"Videos","mp4 mov m4v avi mkv wmv webm mpg mpeg mts m2ts 3gp flv vob ts"},
      {"Music","mp3 wav flac aac m4a ogg opus wma aiff aif alac mid midi"},
      {"Documents","pdf doc docx odt rtf txt md pages xls xlsx xlsm csv tsv ods numbers ppt pptx odp key epub mobi azw azw3 eml msg one pub tex log"},
      {"Archives","zip 7z rar tar gz bz2 xz tgz iso cab"}})
      for(auto ext:words(pair.second))d["."+ext]=pair.first;
    return d;
}();
void check(std::atomic_bool&stop) { if(stop.load())throw Cancelled(); }
std::runtime_error io(const std::string&text) {return std::runtime_error(text+": "+std::strerror(errno));}
struct FD {
    int value;
    explicit FD(const fs::path&p,int flags=O_RDONLY,int mode=0600):value(::open(p.c_str(),flags|O_NOFOLLOW|O_CLOEXEC,mode)) {if(value<0)throw io(p.string());}
    ~FD(){if(value>=0)::close(value);}
    FD(const FD&)=delete;FD&operator=(const FD&)=delete;
};
struct stat statPath(const fs::path&p) {struct stat st{};if(::lstat(p.c_str(),&st))throw io(p.string());return st;}
struct stat statFD(int fd) {struct stat st{};if(::fstat(fd,&st))throw io("Cannot inspect open file");return st;}
bool identicalIdentity(const struct stat&a,const struct stat&b) {return a.st_dev==b.st_dev&&a.st_ino==b.st_ino&&a.st_size==b.st_size;}
bool unchanged(const struct stat&a,const struct stat&b) {
    if(!identicalIdentity(a,b))return false;
#ifdef __APPLE__
    return a.st_mtimespec.tv_sec==b.st_mtimespec.tv_sec&&a.st_mtimespec.tv_nsec==b.st_mtimespec.tv_nsec&&a.st_ctimespec.tv_sec==b.st_ctimespec.tv_sec&&a.st_ctimespec.tv_nsec==b.st_ctimespec.tv_nsec;
#else
    return a.st_mtim.tv_sec==b.st_mtim.tv_sec&&a.st_mtim.tv_nsec==b.st_mtim.tv_nsec&&a.st_ctim.tv_sec==b.st_ctim.tv_sec&&a.st_ctim.tv_nsec==b.st_ctim.tv_nsec;
#endif
}
bool pathExists(const fs::path&p) {std::error_code ec;auto s=fs::symlink_status(p,ec);return !ec&&fs::exists(s);}
void noLinks(fs::path p) {
    p=normal(p);while(!p.empty()) {if(pathExists(p)&&fs::is_symlink(fs::symlink_status(p)))throw std::runtime_error("Linked folder/file excluded: "+p.string());auto next=p.parent_path();if(next==p)break;p=next;}
}
bool protectedPath(fs::path p) {
    while(!p.empty()) {if(excluded.count(lower(p.filename().string())))return true;auto next=p.parent_path();if(next==p)break;p=next;}return false;
}
fs::path existingParent(fs::path p) {while(!pathExists(p)){auto next=p.parent_path();if(next==p||next.empty())throw std::runtime_error("Destination has no existing parent.");p=next;}return p;}
void validate(const fs::path&s,const fs::path&d) {
    if(!fs::is_directory(s))throw std::runtime_error("Choose an existing source folder or volume.");
    if(s==d||inside(s,d))throw std::runtime_error("Destination cannot be the source or one of its parent folders.");
    if(protectedPath(s)||protectedPath(d))throw std::runtime_error("Choose personal folders outside system and application folders.");
    noLinks(s);noLinks(d);
    if(statPath(s).st_dev!=statPath(existingParent(d)).st_dev)throw std::runtime_error("Choose a destination on the same volume as the source.");
}
std::string relativeTo(const fs::path&p,const fs::path&root) {if(!inside(p,root))throw std::runtime_error("Path outside selected folder.");return p.lexically_relative(root).string();}
bool hidden(const fs::path&p,const struct stat&st) {
    const auto name=p.filename().string();if(!name.empty()&&name[0]=='.')return true;
#ifdef __APPLE__
    if(st.st_flags&(UF_HIDDEN|UF_COMPRESSED)) {if(st.st_flags&UF_HIDDEN)return true;}
#ifdef SF_DATALESS
    if(st.st_flags&SF_DATALESS)return true;
#endif
#else
    (void)st;
#endif
    return false;
}
bool safeFile(const fs::path&p,const struct stat&st) {return S_ISREG(st.st_mode)&&!hidden(p,st)&&!protectedExt.count(lower(p.extension().string()))&&!(p.extension().empty()&&(st.st_mode&(S_IXUSR|S_IXGRP|S_IXOTH)));}
// Raw stat fields are used only for consistency. They are never converted into calendar dates.
std::string hashFD(int fd,std::atomic_bool&stop) {
    auto before=statFD(fd);if(!S_ISREG(before.st_mode))throw std::runtime_error("Not a regular file.");
    if(lseek(fd,0,SEEK_SET)<0)throw io("Cannot seek file");
#ifdef __APPLE__
    CC_SHA256_CTX context;CC_SHA256_Init(&context);
#else
    SHA256_CTX context;SHA256_Init(&context);
#endif
    std::vector<unsigned char> buffer(1024*1024);ssize_t count;
    while(true) {check(stop);count=read(fd,buffer.data(),buffer.size());if(count<0){if(errno==EINTR)continue;throw io("Cannot read file");}if(!count)break;
#ifdef __APPLE__
        CC_SHA256_Update(&context,buffer.data(),static_cast<CC_LONG>(count));
#else
        SHA256_Update(&context,buffer.data(),static_cast<size_t>(count));
#endif
    }
    unsigned char digest[32];
#ifdef __APPLE__
    CC_SHA256_Final(digest,&context);
#else
    SHA256_Final(digest,&context);
#endif
    if(!unchanged(before,statFD(fd)))throw std::runtime_error("File changed during reading; left in place.");
    std::ostringstream out;out<<std::hex<<std::setfill('0');for(auto b:digest)out<<std::setw(2)<<int(b);return out.str();
}
void walk(const fs::path&root,const fs::path&exclude,std::vector<std::string>&warnings,std::atomic_bool&stop,const std::function<void(const fs::path&)>&visit) {
    auto device=statPath(root).st_dev;std::vector<fs::path> stack{root};
    while(!stack.empty()) {check(stop);auto dir=stack.back();stack.pop_back();std::vector<fs::path> files,dirs;std::error_code ec;
        fs::directory_iterator iterator(dir,ec),end;
        if(ec){warnings.push_back(dir.string()+": "+ec.message());continue;}
        while(iterator!=end) {
            check(stop);auto p=iterator->path();
            try {auto st=statPath(p);
                if(st.st_dev!=device||S_ISLNK(st.st_mode)||hidden(p,st)){}
                else if(S_ISDIR(st.st_mode)) {
                    if(p!=exclude&&!inside(p,exclude)&&!protectedPath(p)&&!packages.count(lower(p.extension().string())))dirs.push_back(p);
                } else if(safeFile(p,st))files.push_back(p);
            }catch(const std::exception&e){warnings.push_back(p.string()+": "+e.what());}
            iterator.increment(ec);if(ec){warnings.push_back(dir.string()+": "+ec.message());break;}
        }
        std::sort(files.begin(),files.end());std::sort(dirs.begin(),dirs.end());
        for(auto&p:files){check(stop);visit(p);}for(auto it=dirs.rbegin();it!=dirs.rend();++it)stack.push_back(*it);
    }
}
std::string sessionID() {auto now=std::chrono::system_clock::now().time_since_epoch().count();std::random_device random;std::ostringstream out;out<<"mac-"<<now<<"-"<<std::hex<<random();return out.str();}
fs::path uniqueTarget(fs::path p,std::set<fs::path>&reserved) {auto first=p;int n=2;while(pathExists(p)||reserved.count(p)){p=first.parent_path()/(first.stem().string()+" ("+std::to_string(n++)+")"+first.extension().string());}reserved.insert(p);return p;}
void renameExclusive(const fs::path&src,const fs::path&dst) {
#ifdef __APPLE__
    if(renamex_np(src.c_str(),dst.c_str(),RENAME_EXCL))throw io("Cannot move to "+dst.string());
#else
    if(syscall(SYS_renameat2,AT_FDCWD,src.c_str(),AT_FDCWD,dst.c_str(),RENAME_NOREPLACE))throw io("Cannot move to "+dst.string());
#endif
}
void syncDirectory(const fs::path&p) {int fd=open(p.c_str(),O_RDONLY|O_CLOEXEC);if(fd>=0){fsync(fd);close(fd);}}
std::string hex(const std::string&s) {const char*d="0123456789abcdef";std::string r;for(unsigned char c:s){r+=d[c>>4];r+=d[c&15];}return r;}
std::string unhex(const std::string&s) {if(s.size()%2)throw std::runtime_error("Damaged history path.");std::string r;auto val=[](char c){if(c>='0'&&c<='9')return c-'0';if(c>='a'&&c<='f')return c-'a'+10;throw std::runtime_error("Invalid history encoding.");};for(size_t i=0;i<s.size();i+=2){int c=val(s[i])*16+val(s[i+1]);if(!c)throw std::runtime_error("Invalid history path.");r+=char(c);}return r;}
struct JournalFailure:std::runtime_error {using std::runtime_error::runtime_error;};
struct Journal {
    FD file;
    fs::path path;
    Journal(const fs::path&p,bool create):file(p,O_WRONLY|O_APPEND|(create?(O_CREAT|O_EXCL):0)),path(p) {if(flock(file.value,LOCK_EX|LOCK_NB))throw std::runtime_error("This session is already in use.");}
    void append(const std::string&line) {std::string row=line+"\n";size_t offset=0;while(offset<row.size()){auto n=write(file.value,row.data()+offset,row.size()-offset);if(n<=0){if(n<0&&errno==EINTR)continue;throw JournalFailure("Cannot save move history. Stop and use Undo for: "+path.string());}offset+=size_t(n);}if(fsync(file.value))throw JournalFailure("Cannot sync move history. Stop and use Undo for: "+path.string());}
};
std::string csv(const std::string&s) {std::string r="\"";for(char c:s){if(c=='\"')r+='\"';r+=c;}return r+'\"';}
std::vector<std::string> split(const std::string&s) {std::vector<std::string>v;size_t start=0,pos;while((pos=s.find('\t',start))!=std::string::npos){v.push_back(s.substr(start,pos-start));start=pos+1;}v.push_back(s.substr(start));return v;}
}
fs::path normal(const fs::path&p) {if(p.empty())throw std::runtime_error("Choose a source and destination first.");auto result=fs::absolute(p).lexically_normal();while(result!=result.root_path()&&result.filename().empty())result=result.parent_path();return result;}
bool inside(const fs::path&child,const fs::path&parent) {if(parent.empty())return false;auto c=normal(child),p=normal(parent);if(c==p)return false;auto ci=c.begin();for(auto pi=p.begin();pi!=p.end();++pi,++ci)if(ci==c.end()||*ci!=*pi)return false;return true;}
std::string category(const fs::path&p) {auto it=types.find(lower(p.extension().string()));return it==types.end()?"Other":it->second;}
std::string hashFile(const fs::path&p,std::atomic_bool&stop) {noLinks(p);FD file(p);return hashFD(file.value,stop);}
Plan scan(const fs::path&source,const fs::path&destination,std::atomic_bool&stop,Progress progress) {
    Plan p;p.source=normal(source);p.destination=normal(destination);p.session=sessionID();validate(p.source,p.destination);
    std::map<std::string,fs::path> keepers;std::set<fs::path> reserved;
    for(auto&c:categories) {auto dir=p.destination/c;if(!fs::is_directory(dir))continue;noLinks(dir);
        walk(dir,{},p.warnings,stop,[&](const fs::path&file){try{progress("Checking existing collection: "+file.string());auto key=std::to_string(statPath(file).st_size)+":"+hashFile(file,stop);keepers.emplace(key,file);}catch(const Cancelled&){throw;}catch(const std::exception&e){p.warnings.push_back(file.string()+": "+e.what());}});
    }
    walk(p.source,p.destination,p.warnings,stop,[&](const fs::path&file){
        try {progress("Scanning: "+file.string());auto before=statPath(file);auto hash=hashFile(file,stop);if(!unchanged(before,statPath(file)))throw std::runtime_error("File changed since scan; skipped.");
            auto key=std::to_string(before.st_size)+":"+hash;auto it=keepers.find(key);bool dup=it!=keepers.end();auto c=category(file);auto rel=relativeTo(file,p.source);
            auto target=uniqueTarget(dup?p.destination/"Duplicates"/p.session/rel:p.destination/c/rel,reserved);
            p.entries.push_back({file,target,dup?it->second:fs::path{},c,hash,uint64_t(before.st_size),dup});p.bytes+=uint64_t(before.st_size);if(!dup)keepers[key]=target;
        }catch(const Cancelled&){throw;}catch(const std::exception&e){p.warnings.push_back(file.string()+": "+e.what());}
    });return p;
}
Outcome apply(const Plan&p,std::atomic_bool&stop,Progress progress) {
    validate(p.source,p.destination);Outcome result;
    auto history=p.destination/".pupster-history";noLinks(history);fs::create_directories(history);noLinks(history);
    result.journal=history/(p.session+".pfo");Journal log(result.journal,true);
    log.append("PFO1\t"+hex(p.source.string())+"\t"+hex(p.destination.string())+"\t"+hex(p.session));syncDirectory(history);
    for(size_t i=0;i<p.entries.size();++i) {
        if(stop.load()){result.cancelled=true;break;}auto&e=p.entries[i];progress("Moving "+std::to_string(i+1)+" / "+std::to_string(p.entries.size())+": "+e.source.string());
        try {
            if(!inside(e.source,p.source)||!inside(e.target,p.destination)||inside(e.source,p.destination))throw std::runtime_error("Invalid move path.");
            noLinks(e.source);noLinks(e.target);auto original=statPath(e.source);
            if(!safeFile(e.source,original)||protectedPath(e.source))throw std::runtime_error("Protected file skipped.");
            if(uint64_t(original.st_size)!=e.length)throw std::runtime_error("File changed since preview; scan again.");
            if(pathExists(e.target))throw std::runtime_error("Destination now exists; scan again.");
            FD input(e.source);if(flock(input.value,LOCK_SH|LOCK_NB))throw std::runtime_error("File is busy.");
            if(hashFD(input.value,stop)!=e.hash)throw std::runtime_error("Contents changed since preview; scan again.");
            std::unique_ptr<FD>keeper;
            if(e.duplicate) {
                noLinks(e.keeper);keeper=std::make_unique<FD>(e.keeper);if(flock(keeper->value,LOCK_SH|LOCK_NB))throw std::runtime_error("Kept copy is busy.");
                if(uint64_t(statFD(keeper->value).st_size)!=e.length||hashFD(keeper->value,stop)!=e.hash)throw std::runtime_error("Kept copy is missing or changed; duplicate left in place.");
                lseek(input.value,0,SEEK_SET);lseek(keeper->value,0,SEEK_SET);std::array<char,65536>a,b;
                while(true) {check(stop);ssize_t n=read(input.value,a.data(),a.size());if(n<0)throw io("Duplicate read failed");if(!n)break;ssize_t got=0;while(got<n){auto k=read(keeper->value,b.data()+got,size_t(n-got));if(k<=0)throw std::runtime_error("Duplicate comparison failed.");got+=k;}if(memcmp(a.data(),b.data(),size_t(n)))throw std::runtime_error("Files differ; duplicate left in place.");}
                if(hashFD(keeper->value,stop)!=e.hash)throw std::runtime_error("Kept copy changed during comparison.");
            }
            if(!unchanged(original,statFD(input.value))||!identicalIdentity(original,statPath(e.source)))throw std::runtime_error("Source changed; left in place.");
            fs::create_directories(e.target.parent_path());noLinks(e.target);
            if(original.st_dev!=statPath(e.target.parent_path()).st_dev)throw std::runtime_error("Destination is on a different volume.");
            log.append("I\t"+std::to_string(i)+"\t"+hex(e.source.string())+"\t"+hex(e.target.string())+"\t"+e.hash+"\t"+std::to_string(e.length));
            renameExclusive(e.source,e.target);++result.moved;syncDirectory(e.source.parent_path());syncDirectory(e.target.parent_path());log.append("D\t"+std::to_string(i));
        }catch(const Cancelled&){result.cancelled=true;break;}catch(const JournalFailure&){throw;}catch(const std::exception&ex){++result.skipped;result.errors.push_back(e.source.string()+": "+ex.what());}
    }
    log.append(result.cancelled?"STOP":"COMPLETE");return result;
}
Outcome undo(const fs::path&journal,std::atomic_bool&stop,Progress progress) {
    noLinks(journal);FD input(journal);if(flock(input.value,LOCK_EX|LOCK_NB))throw std::runtime_error("This history is already in use.");
    std::string raw;std::array<char,65536>buffer;ssize_t n;while((n=read(input.value,buffer.data(),buffer.size()))>0)raw.append(buffer.data(),size_t(n));if(n<0)throw io("Cannot read history");
    auto newline=raw.find_last_of('\n');if(newline==std::string::npos)throw std::runtime_error("History header is incomplete.");
    // Ignore an incomplete final line, keeping the original as a recovery backup before repair.
    size_t valid=newline+1;std::istringstream stream(raw.substr(0,valid));std::string line;std::getline(stream,line);auto h=split(line);
    if(h.size()!=4||h[0]!="PFO1")throw std::runtime_error("Choose a Mac .pfo move history.");
    fs::path source=normal(unhex(h[1])),dest=normal(unhex(h[2]));std::string session=unhex(h[3]);validate(source,dest);
    if(normal(journal.parent_path())!=dest/".pupster-history"||journal.filename()!=session+".pfo")throw std::runtime_error("Keep history in its original Organised folder.");
    std::vector<std::vector<std::string>>intents;std::set<std::string>restored;
    while(std::getline(stream,line)) {auto v=split(line);if(v[0]=="I"){if(v.size()!=6)throw std::runtime_error("Damaged history record.");intents.push_back(v);}else if(v[0]=="R"){if(v.size()!=2)throw std::runtime_error("Damaged restore record.");restored.insert(v[1]);}else if(v[0]!="D"&&v[0]!="STOP"&&v[0]!="COMPLETE"&&v[0]!="UNDO")throw std::runtime_error("Unknown history record.");}
    // Release read lock before the append handle takes exclusive ownership.
    flock(input.value,LOCK_UN);
    Journal log(journal,false);
    if(valid!=raw.size()) {
        auto backup=journal.string()+".before-recovery-"+sessionID();fs::copy_file(journal,backup,fs::copy_options::none);
        if(ftruncate(log.file.value,off_t(valid))||fsync(log.file.value))throw io("Cannot repair interrupted history tail");
    }
    Outcome result;result.journal=journal;
    for(auto it=intents.rbegin();it!=intents.rend();++it) {
        if(stop.load()){result.cancelled=true;break;}auto&v=*it;if(restored.count(v[1]))continue;
        fs::path original=normal(unhex(v[2])),target=normal(unhex(v[3]));auto hash=v[4];progress("Restoring: "+original.string());
        try {
            if(!inside(original,source)||inside(original,dest)||!inside(target,dest)||protectedPath(original))throw std::runtime_error("Invalid restore path.");
            auto rel=fs::path(relativeTo(original,source));auto ordinary=dest/category(original)/rel;auto duplicate=dest/"Duplicates"/session/rel;
            if(target.parent_path()!=ordinary.parent_path()&&target.parent_path()!=duplicate.parent_path())throw std::runtime_error("Invalid restore directory.");
            noLinks(original);noLinks(target);
            if(pathExists(original)) {
                if(!pathExists(target)&&hashFile(original,stop)==hash){log.append("R\t"+v[1]);continue;}
                throw std::runtime_error("Original location is occupied; nothing overwritten.");
            }
            FD file(target);auto before=statFD(file.value);if(flock(file.value,LOCK_SH|LOCK_NB))throw std::runtime_error("File is busy.");
            if(hashFD(file.value,stop)!=hash)throw std::runtime_error("Organised file has been edited; left in place.");
            fs::create_directories(original.parent_path());noLinks(original);
            if(!unchanged(before,statFD(file.value))||!identicalIdentity(before,statPath(target)))throw std::runtime_error("File changed during restore.");
            if(before.st_dev!=statPath(original.parent_path()).st_dev)throw std::runtime_error("Original location is now a different volume.");
            renameExclusive(target,original);++result.moved;syncDirectory(target.parent_path());syncDirectory(original.parent_path());log.append("R\t"+v[1]);
        }catch(const Cancelled&){result.cancelled=true;break;}catch(const JournalFailure&){throw;}catch(const std::exception&ex){++result.skipped;result.errors.push_back(original.string()+": "+ex.what());}
    }
    log.append("UNDO");return result;
}
void exportCSV(const Plan&p,const fs::path&file) {std::ofstream out(file);if(!out)throw std::runtime_error("Cannot save report.");out<<"Action,Category,Original location,New location,Bytes,SHA256,Kept copy\n";for(auto&e:p.entries)out<<csv(e.duplicate?"Move duplicate":"Organise")<<','<<csv(e.category)<<','<<csv(e.source.string())<<','<<csv(e.target.string())<<','<<e.length<<','<<csv(e.hash)<<','<<csv(e.keeper.string())<<'\n';if(!out)throw std::runtime_error("Report write failed.");}
}
