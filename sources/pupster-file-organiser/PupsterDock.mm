// Set the live Dock icon on the GUI thread, using the supplied image asset.
// A typed C function keeps the Python call independent of Objective-C ABIs.
#import <Cocoa/Cocoa.h>

extern "C" int pupster_apply_dock_icon(const char *utf8_path) {
    @autoreleasepool {
        if (![NSThread isMainThread]) return 1;
        if (!utf8_path) return 2;
        NSString *path = [[NSString alloc] initWithUTF8String:utf8_path];
        NSImage *image = path ? [[NSImage alloc] initWithContentsOfFile:path] : nil;
        if (!image || ![image isValid]) return 3;
        [image setTemplate:NO];
        [[NSApplication sharedApplication] setApplicationIconImage:image];
        return 0;
    }
}
