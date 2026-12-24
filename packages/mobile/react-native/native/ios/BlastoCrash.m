#import <React/RCTBridgeModule.h>

@interface RCT_EXTERN_MODULE(BlastoCrash, NSObject)
RCT_EXTERN_METHOD(install:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(uninstall:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
@end
