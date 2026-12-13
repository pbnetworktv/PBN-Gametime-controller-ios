import {readFile, writeFile} from 'node:fs/promises';

// Keep the two transitive pods outside the capacitor_pods block that sync
// regenerates. A fresh builder may have an outdated CocoaPods specs index.
// The ION spec matches CocoaPods/Specs f/1/3/IONGeolocationLib/3.0.0 with
// the SHA-256 of Ionic's release archive added for verification.
const file = new URL('../ios/App/Podfile', import.meta.url);
const marker = '  # Add your Pods here';
const pods = [
  "  pod 'IONGeolocationLib', :podspec => '../../scripts/IONGeolocationLib.podspec.json'",
  "  pod 'KeychainSwift', :git => 'https://github.com/evgenyneu/keychain-swift.git', :tag => '21.0.0'",
].join('\n');
const template = await readFile(file, 'utf8');
if (!template.includes(pods)) {
  if (!template.includes(marker)) throw Error('Expected the Capacitor iOS Podfile template.');
  await writeFile(file, template.replace(marker, pods));
}
