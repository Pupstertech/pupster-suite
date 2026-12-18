#import <Cocoa/Cocoa.h>
#import <dispatch/dispatch.h>
#include "Engine.hpp"
#include <algorithm>
#include <memory>
#include <mutex>
#include <fstream>
#include <sstream>

static NSString *Text(const std::string&s){NSString *v=[[NSString alloc]initWithBytes:s.data() length:s.size() encoding:NSUTF8StringEncoding];return v?:@"(unreadable filename)";}
static std::string Bytes(NSString*s){return s.UTF8String?std::string(s.UTF8String):std::string();}
static NSString *SizeText(uint64_t n){return [NSByteCountFormatter stringFromByteCount:(long long)n countStyle:NSByteCountFormatterCountStyleFile];}

@interface PFODelegate:NSObject<NSApplicationDelegate,NSWindowDelegate,NSTableViewDataSource,NSTableViewDelegate,NSTextFieldDelegate> {
    NSWindow *_window;
    NSTextField *_source,*_destination,*_summary,*_status,*_details;
    NSButton *_pickSource,*_pickDestination,*_scan,*_organise,*_stopButton,*_undo,*_open,*_export;
    NSTableView *_files,*_categories;
    NSImageView *_image;
    NSProgressIndicator *_progress;
    NSTimer *_timer;
    NSArray<NSString*> *_categoryNames;
    std::shared_ptr<pfo::Plan> _plan;
    std::vector<size_t> _visible;
    std::atomic_bool _stop;
    std::mutex _progressMutex;
    std::string _progressText;
    bool _busy;
    NSString *_lastJournal;
    NSString *_suggestedDestination;
}
@end

@implementation PFODelegate
- (NSButton*)button:(NSString*)title action:(SEL)selector {
    NSButton*b=[NSButton buttonWithTitle:title target:self action:selector];b.bezelStyle=NSBezelStyleRounded;return b;
}
- (NSScrollView*)scroll:(NSView*)view {
    NSScrollView*s=[[NSScrollView alloc]init];s.hasVerticalScroller=YES;s.hasHorizontalScroller=YES;s.autohidesScrollers=YES;s.documentView=view;s.borderType=NSBezelBorder;return s;
}
- (void)applicationDidFinishLaunching:(NSNotification*)notification {
    (void)notification;_stop=false;_busy=false;
    _categoryNames=@[@"All files",@"Photos",@"Documents",@"Videos",@"Music",@"Archives",@"Other",@"Duplicates"];
    [self setupMenu];
    NSRect screen=NSScreen.mainScreen.visibleFrame;
    _window=[[NSWindow alloc]initWithContentRect:NSMakeRect(0,0,MIN(1380,screen.size.width-40),MIN(800,screen.size.height-60)) styleMask:(NSWindowStyleMaskTitled|NSWindowStyleMaskClosable|NSWindowStyleMaskMiniaturizable|NSWindowStyleMaskResizable) backing:NSBackingStoreBuffered defer:NO];
    _window.title=@"Pupster File Organiser 0.1.2";_window.minSize=NSMakeSize(1050,650);_window.delegate=self;[_window center];
    NSView*content=_window.contentView;
    NSStackView*root=[NSStackView stackViewWithViews:@[]];root.orientation=NSUserInterfaceLayoutOrientationVertical;root.alignment=NSLayoutAttributeLeading;root.spacing=12;root.translatesAutoresizingMaskIntoConstraints=NO;[content addSubview:root];
    [NSLayoutConstraint activateConstraints:@[[root.leadingAnchor constraintEqualToAnchor:content.leadingAnchor constant:20],[root.trailingAnchor constraintEqualToAnchor:content.trailingAnchor constant:-20],[root.topAnchor constraintEqualToAnchor:content.topAnchor constant:18],[root.bottomAnchor constraintEqualToAnchor:content.bottomAnchor constant:-16]]];
    NSTextField*title=[NSTextField labelWithString:@"PUPSTER  |  File Organiser"];title.font=[NSFont boldSystemFontOfSize:26];[root addArrangedSubview:title];
    _source=[[NSTextField alloc]init];_source.placeholderString=@"Choose a folder or external drive";_source.delegate=self;
    _destination=[[NSTextField alloc]init];_destination.placeholderString=@"Organised folder on the same volume";_destination.delegate=self;
    _pickSource=[self button:@"Choose source…" action:@selector(chooseSource:)];_pickDestination=[self button:@"Choose folder…" action:@selector(chooseDestination:)];
    NSGridView*paths=[NSGridView gridViewWithViews:@[@[[NSTextField labelWithString:@"Scan folder / drive"],_source,_pickSource],@[[NSTextField labelWithString:@"Save organised files"],_destination,_pickDestination]]];paths.columnSpacing=10;paths.rowSpacing=8;[paths columnAtIndex:1].xPlacement=NSGridCellPlacementFill;[paths rowAtIndex:0].yPlacement=NSGridCellPlacementCenter;[paths rowAtIndex:1].yPlacement=NSGridCellPlacementCenter;
    [root addArrangedSubview:paths];[paths.widthAnchor constraintEqualToAnchor:root.widthAnchor].active=YES;
    _scan=[self button:@"1. Scan & preview" action:@selector(startScan:)];_organise=[self button:@"2. Organise files" action:@selector(startApply:)];_stopButton=[self button:@"Stop" action:@selector(stop:)];_undo=[self button:@"Undo a session…" action:@selector(startUndo:)];_open=[self button:@"Open destination" action:@selector(openDestination:)];_export=[self button:@"Save preview CSV…" action:@selector(exportCSV:)];
    NSStackView*actions=[NSStackView stackViewWithViews:@[_scan,_organise,_stopButton,_undo,_open,_export]];actions.spacing=8;actions.orientation=NSUserInterfaceLayoutOrientationHorizontal;[root addArrangedSubview:actions];
    _summary=[NSTextField labelWithString:@"Choose a folder or drive. Scan first, review, then organise."];_summary.font=[NSFont systemFontOfSize:12 weight:NSFontWeightMedium];[root addArrangedSubview:_summary];
    NSSplitView*outer=[[NSSplitView alloc]init];outer.vertical=YES;outer.dividerStyle=NSSplitViewDividerStyleThin;outer.translatesAutoresizingMaskIntoConstraints=NO;
    _categories=[[NSTableView alloc]initWithFrame:NSMakeRect(0,0,180,400)];_categories.autoresizingMask=NSViewWidthSizable;NSTableColumn*category=[[NSTableColumn alloc]initWithIdentifier:@"Category"];category.width=180;[_categories addTableColumn:category];_categories.headerView=nil;_categories.rowHeight=28;_categories.dataSource=self;_categories.delegate=self;_categories.allowsEmptySelection=NO;
    NSScrollView*sidebar=[self scroll:_categories];[outer addSubview:sidebar];[sidebar.widthAnchor constraintGreaterThanOrEqualToConstant:160].active=YES;
    NSSplitView*inner=[[NSSplitView alloc]init];inner.vertical=YES;inner.dividerStyle=NSSplitViewDividerStyleThin;
    _files=[[NSTableView alloc]initWithFrame:NSMakeRect(0,0,930,400)];_files.dataSource=self;_files.delegate=self;_files.rowHeight=26;_files.usesAlternatingRowBackgroundColors=YES;_files.allowsMultipleSelection=NO;_files.columnAutoresizingStyle=NSTableViewNoColumnAutoresizing;
    NSArray*names=@[@"Action",@"Type",@"Original location",@"New location"];NSArray*widths=@[@120,@90,@360,@360];
    for(NSUInteger i=0;i<names.count;i++){NSTableColumn*c=[[NSTableColumn alloc]initWithIdentifier:names[i]];c.title=names[i];c.width=[widths[i] doubleValue];c.minWidth=70;[_files addTableColumn:c];}
    NSScrollView*fileScroll=[self scroll:_files];[inner addSubview:fileScroll];
    NSStackView*preview=[NSStackView stackViewWithViews:@[]];preview.orientation=NSUserInterfaceLayoutOrientationVertical;preview.alignment=NSLayoutAttributeLeading;preview.spacing=10;preview.edgeInsets=NSEdgeInsetsMake(12,12,12,12);
    NSTextField*previewTitle=[NSTextField labelWithString:@"FILE PREVIEW"];previewTitle.font=[NSFont systemFontOfSize:12 weight:NSFontWeightSemibold];[preview addArrangedSubview:previewTitle];
    _image=[[NSImageView alloc]init];_image.imageScaling=NSImageScaleProportionallyUpOrDown;[preview addArrangedSubview:_image];[_image.heightAnchor constraintEqualToConstant:230].active=YES;[_image.widthAnchor constraintEqualToAnchor:preview.widthAnchor constant:-24].active=YES;
    _details=[NSTextField wrappingLabelWithString:@"Select a file to see its original and proposed locations."];_details.selectable=YES;_details.font=[NSFont systemFontOfSize:12];[_details.widthAnchor constraintLessThanOrEqualToConstant:300].active=YES;[preview addArrangedSubview:_details];
    NSView*spacer=[[NSView alloc]init];[preview addArrangedSubview:spacer];[spacer setContentHuggingPriority:1 forOrientation:NSLayoutConstraintOrientationVertical];[inner addSubview:preview];[preview.widthAnchor constraintGreaterThanOrEqualToConstant:250].active=YES;
    [outer addSubview:inner];[root addArrangedSubview:outer];[outer.widthAnchor constraintEqualToAnchor:root.widthAnchor].active=YES;[outer.heightAnchor constraintGreaterThanOrEqualToConstant:300].active=YES;[outer setContentHuggingPriority:1 forOrientation:NSLayoutConstraintOrientationVertical];
    _progress=[[NSProgressIndicator alloc]init];_progress.style=NSProgressIndicatorStyleBar;_progress.indeterminate=YES;_progress.displayedWhenStopped=YES;[root addArrangedSubview:_progress];[_progress.widthAnchor constraintEqualToAnchor:root.widthAnchor].active=YES;
    _status=[NSTextField labelWithString:@"Local processing. Files keep their names and folder paths. Nothing is permanently deleted."];_status.lineBreakMode=NSLineBreakByTruncatingMiddle;[_status setContentCompressionResistancePriority:100 forOrientation:NSLayoutConstraintOrientationHorizontal];[root addArrangedSubview:_status];[_status.widthAnchor constraintEqualToAnchor:root.widthAnchor].active=YES;
    _source.stringValue=NSHomeDirectory();_destination.stringValue=[NSHomeDirectory() stringByAppendingPathComponent:@"Organised"];_suggestedDestination=_destination.stringValue;
    NSUserDefaults*settings=NSUserDefaults.standardUserDefaults;NSString*lastSource=[settings stringForKey:@"source"],*lastDest=[settings stringForKey:@"destination"];
    if(lastSource.length&&lastDest.length){_source.stringValue=lastSource;_destination.stringValue=lastDest;_suggestedDestination=lastDest;}
    [_categories selectRowIndexes:[NSIndexSet indexSetWithIndex:0] byExtendingSelection:NO];[self updateButtons];
    _timer=[NSTimer scheduledTimerWithTimeInterval:0.15 target:self selector:@selector(tick:) userInfo:nil repeats:YES];
    [_window makeKeyAndOrderFront:nil];[NSApp activateIgnoringOtherApps:YES];[content layoutSubtreeIfNeeded];[outer setPosition:180 ofDividerAtIndex:0];[inner setPosition:MAX(440,inner.bounds.size.width-300) ofDividerAtIndex:0];
}
- (void)setupMenu {
    NSMenu*menu=[[NSMenu alloc]init];NSMenuItem*app=[[NSMenuItem alloc]init];[menu addItem:app];NSMenu*appMenu=[[NSMenu alloc]init];
    [appMenu addItemWithTitle:@"About Pupster File Organiser" action:@selector(orderFrontStandardAboutPanel:) keyEquivalent:@""];[appMenu addItem:NSMenuItem.separatorItem];[appMenu addItemWithTitle:@"Quit Pupster File Organiser" action:@selector(terminate:) keyEquivalent:@"q"];app.submenu=appMenu;
    NSMenuItem*edit=[[NSMenuItem alloc]init];[menu addItem:edit];NSMenu*editMenu=[[NSMenu alloc]initWithTitle:@"Edit"];[editMenu addItemWithTitle:@"Cut" action:@selector(cut:) keyEquivalent:@"x"];[editMenu addItemWithTitle:@"Copy" action:@selector(copy:) keyEquivalent:@"c"];[editMenu addItemWithTitle:@"Paste" action:@selector(paste:) keyEquivalent:@"v"];[editMenu addItemWithTitle:@"Select All" action:@selector(selectAll:) keyEquivalent:@"a"];edit.submenu=editMenu;NSApp.mainMenu=menu;
}
- (void)updateButtons {
    _source.editable=_destination.editable=!_busy;_pickSource.enabled=_pickDestination.enabled=!_busy;
    _scan.enabled=!_busy&&_source.stringValue.length>0&&_destination.stringValue.length>0;_organise.enabled=!_busy&&_plan&&!_plan->entries.empty();_stopButton.enabled=_busy;_undo.enabled=!_busy;_export.enabled=!_busy&&bool(_plan);
    BOOL directory=NO;_open.enabled=!_busy&&[NSFileManager.defaultManager fileExistsAtPath:_destination.stringValue isDirectory:&directory]&&directory;
}
- (void)setBusy:(BOOL)busy { _busy=busy; if(busy){_stop=false;[_progress startAnimation:nil];}else{[_progress stopAnimation:nil];std::lock_guard<std::mutex>lock(_progressMutex);_progressText.clear();}[self updateButtons];}
- (void)tick:(NSTimer*)timer {(void)timer;std::lock_guard<std::mutex>lock(_progressMutex);if(!_progressText.empty()){_status.stringValue=Text(_progressText);_progressText.clear();}}
- (void)progress:(const std::string&)text {std::lock_guard<std::mutex>lock(_progressMutex);_progressText=text;}
- (void)clearPlan { _plan.reset();_visible.clear();[_files reloadData];[_categories reloadData];_image.image=nil;_details.stringValue=@"Select a file to inspect it.";_summary.stringValue=@"Ready to scan. No files have moved.";[self updateButtons];}
- (void)controlTextDidChange:(NSNotification*)notification {
    if(_busy)return;[self clearPlan];
    if(notification.object==_source&&(_destination.stringValue.length==0||[_destination.stringValue isEqualToString:_suggestedDestination])){_suggestedDestination=[_source.stringValue stringByAppendingPathComponent:@"Organised"];_destination.stringValue=_suggestedDestination;}
    [self updateButtons];
}
- (void)chooseSource:(id)sender {
    (void)sender;NSOpenPanel*panel=NSOpenPanel.openPanel;panel.canChooseFiles=NO;panel.canChooseDirectories=YES;panel.allowsMultipleSelection=NO;panel.prompt=@"Choose source";panel.message=@"Choose a personal folder or external drive. External drives are under /Volumes.";panel.directoryURL=[NSURL fileURLWithPath:@"/Volumes" isDirectory:YES];
    if([panel runModal]==NSModalResponseOK){
        try {auto path=pfo::fs::canonical(pfo::fs::path(Bytes(panel.URL.path)));_source.stringValue=Text(path.string());}catch(...){_source.stringValue=panel.URL.path;}
        _destination.stringValue=[_source.stringValue stringByAppendingPathComponent:@"Organised"];_suggestedDestination=_destination.stringValue;[self clearPlan];
    }
}
- (void)chooseDestination:(id)sender {
    (void)sender;NSOpenPanel*panel=NSOpenPanel.openPanel;panel.canChooseFiles=NO;panel.canChooseDirectories=YES;panel.canCreateDirectories=YES;panel.prompt=@"Choose destination";panel.message=@"Choose the Organised folder on the same volume. Existing files will be checked and kept.";panel.directoryURL=[NSURL fileURLWithPath:_source.stringValue isDirectory:YES];
    if([panel runModal]==NSModalResponseOK){try{_destination.stringValue=Text(pfo::fs::canonical(pfo::fs::path(Bytes(panel.URL.path))).string());}catch(...){_destination.stringValue=panel.URL.path;}[self clearPlan];}
}
- (void)showError:(NSString*)text {NSAlert*a=[[NSAlert alloc]init];a.messageText=@"Operation stopped";a.informativeText=text;[a runModal];_status.stringValue=text;}
- (void)showReport:(NSString*)title lines:(const std::vector<std::string>&)lines {
    if(lines.empty())return;NSAlert*alert=[[NSAlert alloc]init];alert.messageText=title;alert.informativeText=[NSString stringWithFormat:@"%lu items. Affected files remain in place. You can save the full report.",(unsigned long)lines.size()];[alert addButtonWithTitle:@"Close"];[alert addButtonWithTitle:@"Save report…"];
    NSScrollView*scroll=[[NSScrollView alloc]initWithFrame:NSMakeRect(0,0,760,300)];scroll.hasVerticalScroller=YES;scroll.hasHorizontalScroller=YES;NSTextView*view=[[NSTextView alloc]initWithFrame:NSMakeRect(0,0,740,300)];view.editable=NO;view.font=[NSFont userFixedPitchFontOfSize:11];NSMutableString*display=[NSMutableString string];size_t limit=std::min(lines.size(),size_t(200));for(size_t i=0;i<limit;i++)[display appendFormat:@"%@\n",Text(lines[i])];if(lines.size()>limit)[display appendString:@"\nAdditional items are included in the saved report.\n"];view.string=display;scroll.documentView=view;alert.accessoryView=scroll;
    if([alert runModal]==NSAlertSecondButtonReturn){NSSavePanel*save=NSSavePanel.savePanel;save.nameFieldStringValue=@"Pupster-file-report.txt";if([save runModal]==NSModalResponseOK){std::ofstream out(Bytes(save.URL.path));for(auto&line:lines)out<<line<<'\n';if(!out)[self showError:@"Could not save the report."];}}
}
- (void)startScan:(id)sender {
    (void)sender;[_window makeFirstResponder:nil];[self clearPlan];std::string source=Bytes(_source.stringValue),dest=Bytes(_destination.stringValue);[self setBusy:YES];_status.stringValue=@"Scanning selected folders…";
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED,0),^{
        @autoreleasepool {
            try {auto plan=std::make_shared<pfo::Plan>(pfo::scan(source,dest,self->_stop,[self](const std::string&s){[self progress:s];}));dispatch_async(dispatch_get_main_queue(),^{self->_plan=plan;[self setBusy:NO];[self filterFiles];[self->_categories reloadData];size_t duplicates=0;for(auto&e:plan->entries)duplicates+=e.duplicate;self->_summary.stringValue=[NSString stringWithFormat:@"%lu files  |  %lu exact duplicates  |  %@  |  %lu warnings",(unsigned long)plan->entries.size(),(unsigned long)duplicates,SizeText(plan->bytes),(unsigned long)plan->warnings.size()];self->_status.stringValue=@"Preview ready. No files have moved.";[self showReport:@"Scan warnings" lines:plan->warnings];});}
            catch(const pfo::Cancelled&){dispatch_async(dispatch_get_main_queue(),^{[self setBusy:NO];self->_status.stringValue=@"Scan stopped. No files were moved.";});}
            catch(const std::exception&e){NSString*message=Text(e.what());dispatch_async(dispatch_get_main_queue(),^{[self setBusy:NO];[self showError:message];});}
        }
    });
}
- (void)filterFiles {
    _visible.clear();NSInteger row=_categories.selectedRow;if(row<0)row=0;std::string category=Bytes(_categoryNames[(NSUInteger)row]);
    if(_plan)for(size_t i=0;i<_plan->entries.size();i++){auto&e=_plan->entries[i];if(row==0||(category=="Duplicates"?e.duplicate:!e.duplicate&&e.category==category))_visible.push_back(i);}
    [_files reloadData];[self preview];[self updateButtons];
}
- (NSInteger)numberOfRowsInTableView:(NSTableView*)table {return table==_categories?(NSInteger)_categoryNames.count:(NSInteger)_visible.size();}
- (NSView*)tableView:(NSTableView*)table viewForTableColumn:(NSTableColumn*)column row:(NSInteger)row {
    NSString*identifier=column.identifier;NSTableCellView*cell=[table makeViewWithIdentifier:identifier owner:self];if(!cell){cell=[[NSTableCellView alloc]init];cell.identifier=identifier;NSTextField*label=[NSTextField labelWithString:@""];label.lineBreakMode=NSLineBreakByTruncatingMiddle;label.translatesAutoresizingMaskIntoConstraints=NO;[cell addSubview:label];cell.textField=label;[NSLayoutConstraint activateConstraints:@[[label.leadingAnchor constraintEqualToAnchor:cell.leadingAnchor constant:4],[label.trailingAnchor constraintEqualToAnchor:cell.trailingAnchor constant:-4],[label.centerYAnchor constraintEqualToAnchor:cell.centerYAnchor]]];}
    NSString*value=@"";
    if(table==_categories){if(row>=0&&(NSUInteger)row<_categoryNames.count){NSString*name=_categoryNames[(NSUInteger)row];size_t count=0;if(_plan)for(auto&e:_plan->entries)if(row==0||([name isEqualToString:@"Duplicates"]?e.duplicate:!e.duplicate&&e.category==Bytes(name)))count++;value=[NSString stringWithFormat:@"%@ (%lu)",name,(unsigned long)count];}}
    else if(_plan&&row>=0&&(size_t)row<_visible.size()){auto&e=_plan->entries[_visible[(size_t)row]];if([identifier isEqualToString:@"Action"])value=e.duplicate?@"Move duplicate":@"Organise";else if([identifier isEqualToString:@"Type"])value=Text(e.category);else if([identifier isEqualToString:@"Original location"])value=Text(e.source.string());else value=Text(e.target.string());}
    cell.textField.stringValue=value;cell.toolTip=value;return cell;
}
- (void)tableViewSelectionDidChange:(NSNotification*)notification {if(notification.object==_categories)[self filterFiles];else [self preview];}
- (void)preview {
    _image.image=nil;_details.stringValue=@"Select a file to inspect its original and proposed locations.";NSInteger row=_files.selectedRow;if(!_plan||row<0||(size_t)row>=_visible.size())return;
    auto&e=_plan->entries[_visible[(size_t)row]];NSMutableString*text=[NSMutableString stringWithFormat:@"%@\n\nOriginal:\n%@\n\nNew location:\n%@\n\nSize: %@",e.duplicate?@"Move duplicate":@"Organise",Text(e.source.string()),Text(e.target.string()),SizeText(e.length)];if(e.duplicate)[text appendFormat:@"\n\nKept copy:\n%@",Text(e.keeper.string())];_details.stringValue=text;
    if(e.category=="Photos"&&e.length<=15*1024*1024)_image.image=[[NSImage alloc]initWithContentsOfFile:Text(e.source.string())];
}
- (BOOL)confirm:(NSString*)title message:(NSString*)message {NSAlert*a=[[NSAlert alloc]init];a.messageText=title;a.informativeText=message;[a addButtonWithTitle:@"Proceed"];[a addButtonWithTitle:@"Cancel"];return [a runModal]==NSAlertFirstButtonReturn;}
- (void)finish:(const pfo::Outcome&)out verb:(NSString*)verb {
    [self setBusy:NO];[self clearPlan];_lastJournal=Text(out.journal.string());_summary.stringValue=[NSString stringWithFormat:@"%@ %lu files. Skipped: %lu.%@",verb,(unsigned long)out.moved,(unsigned long)out.skipped,out.cancelled?@" Stopped by you.":@""];_status.stringValue=[@"Move history: " stringByAppendingString:_lastJournal];[self showReport:@"Files left in place" lines:out.errors];NSAlert*a=[[NSAlert alloc]init];a.messageText=_summary.stringValue;a.informativeText=@"Keep .pupster-history with the Organised folder. Undo remains available after reopening the app.";[a runModal];
}
- (void)startApply:(id)sender {
    (void)sender;if(!_plan||_busy)return;auto plan=_plan;NSString*message=[NSString stringWithFormat:@"Move %lu files into:\n%@\n\nFolder paths and filenames are preserved. Exact duplicates go into Duplicates. Empty source folders remain. A saved move history allows Undo.",(unsigned long)plan->entries.size(),Text(plan->destination.string())];if(![self confirm:@"Organise these files?" message:message])return;
    [NSUserDefaults.standardUserDefaults setObject:_source.stringValue forKey:@"source"];[NSUserDefaults.standardUserDefaults setObject:_destination.stringValue forKey:@"destination"];[self setBusy:YES];
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED,0),^{@autoreleasepool{try{auto out=std::make_shared<pfo::Outcome>(pfo::apply(*plan,self->_stop,[self](const std::string&s){[self progress:s];}));dispatch_async(dispatch_get_main_queue(),^{[self finish:*out verb:@"Moved"];});}catch(const std::exception&e){NSString*message=Text(e.what());dispatch_async(dispatch_get_main_queue(),^{[self setBusy:NO];[self clearPlan];[self showError:message];});}}});
}
- (void)startUndo:(id)sender {
    (void)sender;NSOpenPanel*panel=NSOpenPanel.openPanel;panel.canChooseFiles=YES;panel.canChooseDirectories=NO;panel.allowsMultipleSelection=NO;panel.showsHiddenFiles=YES;panel.allowedFileTypes=@[@"pfo"];panel.prompt=@"Choose session";panel.message=@"Choose a Mac move history from Organised/.pupster-history. Press Command-Shift-. in Finder to show hidden folders.";panel.directoryURL=[NSURL fileURLWithPath:[_destination.stringValue stringByAppendingPathComponent:@".pupster-history"] isDirectory:YES];if([panel runModal]!=NSModalResponseOK)return;
    NSString*journal=panel.URL.path;if(![self confirm:@"Restore this session?" message:[@"Restore files to their original locations. Edited files and occupied original locations will be left in place.\n\n" stringByAppendingString:journal]])return;[self clearPlan];[self setBusy:YES];std::string file=Bytes(journal);
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED,0),^{@autoreleasepool{try{auto out=std::make_shared<pfo::Outcome>(pfo::undo(file,self->_stop,[self](const std::string&s){[self progress:s];}));dispatch_async(dispatch_get_main_queue(),^{[self finish:*out verb:@"Restored"];});}catch(const std::exception&e){NSString*message=Text(e.what());dispatch_async(dispatch_get_main_queue(),^{[self setBusy:NO];[self showError:message];});}}});
}
- (void)stop:(id)sender {(void)sender;_stop=true;_status.stringValue=@"Stopping at a safe point…";}
- (void)openDestination:(id)sender {(void)sender;[NSWorkspace.sharedWorkspace openURL:[NSURL fileURLWithPath:_destination.stringValue isDirectory:YES]];}
- (void)exportCSV:(id)sender {(void)sender;if(!_plan)return;NSSavePanel*save=NSSavePanel.savePanel;save.nameFieldStringValue=@"Pupster-file-preview.csv";if([save runModal]==NSModalResponseOK)try{pfo::exportCSV(*_plan,Bytes(save.URL.path));_status.stringValue=[@"Preview saved: " stringByAppendingString:save.URL.path];}catch(const std::exception&e){[self showError:Text(e.what())];}}
- (BOOL)windowShouldClose:(NSWindow*)sender {(void)sender;if(_busy){[self showError:@"Press Stop and wait for the operation to finish before closing."];return NO;}return YES;}
- (NSApplicationTerminateReply)applicationShouldTerminate:(NSApplication*)app {(void)app;if(_busy){[self showError:@"Press Stop and wait for the operation to finish before quitting."];return NSTerminateCancel;}return NSTerminateNow;}
- (BOOL)applicationShouldTerminateAfterLastWindowClosed:(NSApplication*)sender {(void)sender;return YES;}
@end
int main(int argc,const char*argv[]) {
    @autoreleasepool {
        if(argc>1&&std::string(argv[1])=="--self-test")return pfo::selfTest();
        NSApplication*app=NSApplication.sharedApplication;[app setActivationPolicy:NSApplicationActivationPolicyRegular];static PFODelegate*delegate;delegate=[[PFODelegate alloc]init];app.delegate=delegate;[app run];
    }return 0;
}
