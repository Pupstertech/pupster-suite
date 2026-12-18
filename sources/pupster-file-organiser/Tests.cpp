#include "Engine.hpp"
#include <fstream>
#include <chrono>
#include <cstdlib>
#include <iostream>
#include <random>
#include <sstream>
#include <sys/stat.h>
#include <unistd.h>
namespace pfo {
namespace {
void expect(bool condition,const std::string&message){if(!condition)throw std::runtime_error(message);}
void put(const fs::path&root,const std::string&name,const std::string&content){auto p=root/name;fs::create_directories(p.parent_path());std::ofstream f(p,std::ios::binary);f<<content;f.close();if(!f)throw std::runtime_error("Cannot create sample.");}
std::string get(const fs::path&p){std::ifstream in(p,std::ios::binary);return std::string(std::istreambuf_iterator<char>(in),{});}
void progress(const std::string&){}
}
int selfTest() {
    std::atomic_bool stop{false};std::random_device random;
#ifdef __APPLE__
    // The synthetic test tree is created in HOME because /private and Library are protected.
    auto parent=fs::canonical(fs::path(getenv("HOME")));
#else
    auto parent=fs::canonical(fs::temp_directory_path());
#endif
    auto home=parent/(".pupster-organiser-test-"+std::to_string(getpid())+"-"+std::to_string(random()));
    int passed=0;fs::create_directory(home);
    auto test=[&](const std::string&name,const std::function<void(const fs::path&)>&run){auto dir=home/std::to_string(passed);fs::create_directory(dir);run(dir);++passed;std::cout<<"PASS: "<<name<<std::endl;};
    auto scanHere=[&](const fs::path&p){return scan(p,p/"Organised",stop,progress);};
    try {
        test("SHA-256 known content vector",[&](auto r){put(r,"sample.txt","abc");expect(hashFile(r/"sample.txt",stop)=="ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad","SHA-256 must match standard vector");});
        test("Mixed files retain original paths and Undo restores them",[&](auto r){
            put(r,"Family/Holiday/beach.jpg","photo");put(r,"Work/Project/quote.pdf","document");put(r,"Family/Holiday/clip.mp4","video");put(r,"song.flac","music");put(r,"archive.zip","archive");put(r,"loose.xyz","other");
            auto p=scanHere(r);expect(p.entries.size()==6&&!fs::exists(p.destination),"scan must be read-only");auto result=apply(p,stop,progress);expect(result.moved==6&&result.skipped==0,"move all files");
            expect(get(p.destination/"Photos/Family/Holiday/beach.jpg")=="photo","photo structure");expect(get(p.destination/"Documents/Work/Project/quote.pdf")=="document","document structure");expect(undo(result.journal,stop,progress).moved==6,"undo all");
        });
        test("Exact duplicates quarantined while different contents survive",[&](auto r){put(r,"A/pic.jpg","same");put(r,"B/pic.jpg","same");put(r,"C/pic.jpg","different");auto p=scanHere(r);int dup=0;for(auto&e:p.entries)dup+=e.duplicate;expect(dup==1,"one duplicate");auto result=apply(p,stop,progress);expect(result.moved==3,"three moves");expect(undo(result.journal,stop,progress).moved==3,"restore duplicates too");});
        test("Later scans reuse collection and exclude destination",[&](auto r){put(r,"A/pic.jpg","same");apply(scanHere(r),stop,progress);put(r,"B/copy.png","same");auto p=scanHere(r);expect(p.entries.size()==1&&p.entries[0].duplicate,"duplicate of existing collection");apply(p,stop,progress);expect(scanHere(r).entries.empty(),"no recursive output");});
        test("Existing destination names never overwritten",[&](auto r){put(r,"A/pic.jpg","new");put(r,"Organised/Photos/A/pic.jpg","old");auto p=scanHere(r);expect(p.entries[0].target.filename()=="pic (2).jpg","numbered collision");auto result=apply(p,stop,progress);expect(result.moved==1&&get(p.destination/"Photos/A/pic.jpg")=="old","old retained");expect(undo(result.journal,stop,progress).moved==1,"undo numbered move");});
        test("New collision after preview is skipped",[&](auto r){put(r,"doc.pdf","original");auto p=scanHere(r);put(r,"Organised/Documents/doc.pdf","new occupant");expect(apply(p,stop,progress).moved==0,"do not overwrite");expect(get(p.entries[0].target)=="new occupant","occupant intact");});
        test("Same-size edits since preview are caught",[&](auto r){put(r,"file.txt","before");auto p=scanHere(r);put(r,"file.txt","after!");auto out=apply(p,stop,progress);expect(out.moved==0&&out.skipped==1,"content rechecked");expect(get(r/"file.txt")=="after!","source retained");});
        test("File dates are not needed for sorting or Undo",[&](auto r){put(r,"recovered.tif","photo");auto p=scanHere(r);auto time=fs::last_write_time(r/"recovered.tif");fs::last_write_time(r/"recovered.tif",time-std::chrono::hours(24*365*30));auto out=apply(p,stop,progress);expect(out.moved==1,"date-only change accepted");expect(undo(out.journal,stop,progress).moved==1,"undo old date");});
        test("Duplicate left in source if keeper disappears",[&](auto r){put(r,"Organised/Photos/original.jpg","same");put(r,"copy.jpg","same");auto p=scanHere(r);fs::remove(r/"Organised/Photos/original.jpg");expect(apply(p,stop,progress).moved==0&&fs::exists(r/"copy.jpg"),"copy retained");});
        test("Undo does not overwrite original location",[&](auto r){put(r,"doc.pdf","original");auto out=apply(scanHere(r),stop,progress);put(r,"doc.pdf","occupant");auto restore=undo(out.journal,stop,progress);expect(restore.moved==0&&restore.skipped==1&&get(r/"doc.pdf")=="occupant","occupied original safe");});
        test("Undo protects edited organised files",[&](auto r){put(r,"doc.pdf","original");auto p=scanHere(r);auto out=apply(p,stop,progress);put(p.destination,"Documents/doc.pdf","edited");auto restore=undo(out.journal,stop,progress);expect(restore.moved==0&&get(p.entries[0].target)=="edited","edited file intact");});
        test("Repeated Undo is safe",[&](auto r){put(r,"doc.pdf","original");auto out=apply(scanHere(r),stop,progress);undo(out.journal,stop,progress);auto again=undo(out.journal,stop,progress);expect(again.moved==0&&again.skipped==0,"idempotent undo");});
        test("Undo recovers durable intent without completion record",[&](auto r){put(r,"doc.pdf","original");auto out=apply(scanHere(r),stop,progress);auto raw=get(out.journal);auto pos=raw.find('\n',raw.find('\n')+1);std::ofstream f(out.journal);f<<raw.substr(0,pos+1);f.close();expect(undo(out.journal,stop,progress).moved==1,"recover intended move");});
        test("Interrupted final history line repaired and reusable",[&](auto r){put(r,"doc.pdf","original");auto out=apply(scanHere(r),stop,progress);std::ofstream f(out.journal,std::ios::app);f<<"I\tbroken-tail";f.close();expect(undo(out.journal,stop,progress).moved==1,"recover valid records");expect(undo(out.journal,stop,progress).skipped==0,"read repaired log");});
        test("Stop preserves files not moved",[&](auto r){put(r,"doc.pdf","original");auto p=scanHere(r);stop=true;auto out=apply(p,stop,progress);stop=false;expect(out.cancelled&&out.moved==0&&fs::exists(r/"doc.pdf"),"cancel preserves source");});
        test("Symlinks, app bundles, libraries and dependencies excluded",[&](auto r){put(r,"My App.app/Contents/photo.jpg","app");put(r,"Photos.photoslibrary/image.jpg","library");put(r,"project/node_modules/photo.jpg","dependency");put(r,"Library/cache.jpg","cache");put(r,"real/personal.txt","personal");put(r,".hidden.jpg","hidden");fs::create_symlink(r/"real/personal.txt",r/"linked.txt");fs::create_directory_symlink(r/"real",r/"linked-dir");expect(scanHere(r).entries.size()==1,"only personal file");});
        test("Photos on filesystems with executable permission bits included",[&](auto r){put(r,"photo.jpg","photo");chmod((r/"photo.jpg").c_str(),0777);expect(scanHere(r).entries.size()==1,"photo not mistaken for program");});
        test("New symlink destination cannot redirect a planned move",[&](auto r){put(r,"pic.jpg","photo");auto p=scanHere(r);fs::create_directory(r/"elsewhere");fs::create_directory(p.destination);fs::create_directory_symlink(r/"elsewhere",p.destination/"Photos");expect(apply(p,stop,progress).moved==0&&fs::exists(r/"pic.jpg"),"symlink rejected");});
        test("Source and parent destinations rejected",[&](auto r){bool rejected=false;try{scan(r,r,stop,progress);}catch(...){rejected=true;}expect(rejected,"same folder rejected");rejected=false;try{scan(r,r.parent_path(),stop,progress);}catch(...){rejected=true;}expect(rejected,"parent rejected");});
        test("Unicode, zero-byte files and CSV paths retained",[&](auto r){put(r,"Whānau/Illya’s drawing.txt","");put(r,"a,b.txt","comma");auto p=scanHere(r);exportCSV(p,home/"preview.csv");expect(get(home/"preview.csv").find("a,b.txt")!=std::string::npos,"CSV keeps original name");auto out=apply(p,stop,progress);expect(out.moved==2&&undo(out.journal,stop,progress).moved==2,"unicode round trip");});
        std::cout<<"PASS: "<<passed<<" synthetic filesystem tests. No personal folders scanned."<<std::endl;fs::remove_all(home);return 0;
    }catch(const std::exception&e){std::cerr<<"FAIL after "<<passed<<" tests: "<<e.what()<<"\nSynthetic samples retained at "<<home<<std::endl;return 1;}
}
}
#ifdef PFO_TEST_MAIN
int main(){return pfo::selfTest();}
#endif
