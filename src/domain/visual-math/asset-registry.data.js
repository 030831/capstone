// 이 파일은 scripts/visual-math/build-asset-registry.mjs 가 sharp 실측으로 만든다. 손으로 고치지 않는다.
function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze(value[key]);
  }
  return value;
}

export const REGISTRY_VERSION = 'vm-registry-1';

/** 사물 그림(objects.json 의 id 기준). verified 또는 legacy_lowres 만 들어 있다. */
export const ASSET_RECORDS = deepFreeze([
  {
    "objectId": "tangerine",
    "src": "/art/tangerine.webp",
    "width": 150,
    "height": 160,
    "hasAlpha": true,
    "sha256": "561e43d09a643212fabf5f715cff4245bd80d9c65ab38978798764bb689922fe",
    "status": "legacy_lowres",
    "maxCssPx": 80,
    "gate": null
  },
  {
    "objectId": "donut",
    "src": "/art/donut.webp",
    "width": 166,
    "height": 160,
    "hasAlpha": true,
    "sha256": "53ed90137817885b2b355310d785cadaaad4c650e92bc16e2568a53f59cd8116",
    "status": "legacy_lowres",
    "maxCssPx": 83,
    "gate": null
  },
  {
    "objectId": "kimbap",
    "src": "/art/kimbap.webp",
    "width": 169,
    "height": 160,
    "hasAlpha": true,
    "sha256": "e992b27eb8bd44a5c17663140de523dadbab843dde29ec4c841d36bee9fc51b6",
    "status": "legacy_lowres",
    "maxCssPx": 84,
    "gate": null
  },
  {
    "objectId": "can",
    "src": "/art/juice.webp",
    "width": 107,
    "height": 180,
    "hasAlpha": true,
    "sha256": "88449a4de36bb5abe75d9db94fa72b6f7f357f8c46b3862798e7e060a8341e92",
    "status": "legacy_lowres",
    "maxCssPx": 90,
    "gate": null
  },
  {
    "objectId": "cupnoodle",
    "src": "/art/cupnoodle.webp",
    "width": 148,
    "height": 170,
    "hasAlpha": true,
    "sha256": "783b3dfddaecf2db0cde75e92e13f77ccb3ccc0de31695ab230fd352b1270fba",
    "status": "legacy_lowres",
    "maxCssPx": 85,
    "gate": null
  },
  {
    "objectId": "pencil",
    "src": "/art/pencil.webp",
    "width": 35,
    "height": 260,
    "hasAlpha": true,
    "sha256": "b0a1af0acde22c08bbdfd68719708f0f4ca7ab28885517cd7366c42959c7e80a",
    "status": "legacy_lowres",
    "maxCssPx": 130,
    "gate": null
  },
  {
    "objectId": "chair",
    "src": "/art/chair.webp",
    "width": 140,
    "height": 200,
    "hasAlpha": true,
    "sha256": "91d81a1503d50020f4651ac41743781e8a81de731073e847bc7a3f237ceb3176",
    "status": "legacy_lowres",
    "maxCssPx": 100,
    "gate": null
  },
  {
    "objectId": "ball",
    "src": "/art/ball.webp",
    "width": 164,
    "height": 160,
    "hasAlpha": true,
    "sha256": "4e5ca7ef0865567fd760e5fab82e91bbe32f766366d96a17ab4c9588eb5822fd",
    "status": "legacy_lowres",
    "maxCssPx": 82,
    "gate": null
  }
]);

/** 사물 레지스트리에 넣지 않는 보조 그림(묶음·배경·마스코트). 컴파일러는 쓰지 않는다. */
export const AUXILIARY_ASSETS = deepFreeze([
  {
    "src": "/art/bag_tangerine_2.webp",
    "kind": "bundle",
    "width": 279,
    "height": 360,
    "hasAlpha": true,
    "sha256": "5bbcf43f78c31301578e66ac7321c8ba6923a74800167c71b5b2f101b0056834"
  },
  {
    "src": "/art/bag_tangerine_3.webp",
    "kind": "bundle",
    "width": 279,
    "height": 360,
    "hasAlpha": true,
    "sha256": "1b123188554d1278114d3d36312ddbe28f18c7f807429a023fac2b802bffc0b7"
  },
  {
    "src": "/art/bag_tangerine_4.webp",
    "kind": "bundle",
    "width": 279,
    "height": 360,
    "hasAlpha": true,
    "sha256": "a62c9dd56c34b40ef9f8b836cfb6d026f145e025d229bf4dbd0156044813f4da"
  },
  {
    "src": "/art/bag_tangerine_5.webp",
    "kind": "bundle",
    "width": 279,
    "height": 360,
    "hasAlpha": true,
    "sha256": "21fe2faadd8c7e9e660429561b4ac7d15244baea0cbc91cefd1e9c81990f2787"
  },
  {
    "src": "/art/box_long.webp",
    "kind": "backdrop",
    "width": 400,
    "height": 181,
    "hasAlpha": true,
    "sha256": "ed6cda2fd533c98828683b09ed099c5b8785e8a9496e0ab8a210aa82fccc8aa9"
  },
  {
    "src": "/art/box_long3.webp",
    "kind": "backdrop",
    "width": 400,
    "height": 136,
    "hasAlpha": true,
    "sha256": "7069a536804b4cd5a37a050b2dca60a728fa23da533522baabbc0186f4a09dad"
  },
  {
    "src": "/art/box_square.webp",
    "kind": "backdrop",
    "width": 360,
    "height": 402,
    "hasAlpha": true,
    "sha256": "4388157cf9043b5b604ab0563477adf48b9d05778977cccb62c86e5805dc00ec"
  },
  {
    "src": "/art/box_wide.webp",
    "kind": "backdrop",
    "width": 360,
    "height": 286,
    "hasAlpha": true,
    "sha256": "f52c4f27a4245de7312bc00039958a55e7edcf614925d2186ec1694cf4b383de"
  },
  {
    "src": "/art/counter.webp",
    "kind": "backdrop",
    "width": 1344,
    "height": 86,
    "hasAlpha": true,
    "sha256": "e95c7d98c0fdac3a8005d16438e977f7d5d0c4feb5754334f67bba357436af4d"
  },
  {
    "src": "/art/cupnoodle_pack_3.webp",
    "kind": "bundle",
    "width": 440,
    "height": 216,
    "hasAlpha": true,
    "sha256": "1568419192b7efb69f5f4c64d9614f592640ad2132278254c28a32e7c34a691b"
  },
  {
    "src": "/art/egg_carton_6.webp",
    "kind": "bundle",
    "width": 440,
    "height": 335,
    "hasAlpha": true,
    "sha256": "a53f1d0b37bb1b4283ff3dc3b93bb2b968d57869e8bee5c9abc657b1a193af3a"
  },
  {
    "src": "/art/juice_pack_3.webp",
    "kind": "bundle",
    "width": 440,
    "height": 345,
    "hasAlpha": true,
    "sha256": "2568f2d84cbd54c41ca188c51e5d58c10413a092ea4fa6bb980aa3c628047eae"
  },
  {
    "src": "/art/juice_pack_4.webp",
    "kind": "bundle",
    "width": 440,
    "height": 338,
    "hasAlpha": true,
    "sha256": "549cef2050fe64e2fee0c6170e331efe110a460e440f13922a5f6a6a8e350b74"
  },
  {
    "src": "/art/mascot_ask.webp",
    "kind": "mascot",
    "width": 346,
    "height": 480,
    "hasAlpha": true,
    "sha256": "6daca0ce571a5f08513c5101cd98fdf14151f7c6b29f517030d7f937dc710136"
  },
  {
    "src": "/art/mascot_cheer.webp",
    "kind": "mascot",
    "width": 391,
    "height": 480,
    "hasAlpha": true,
    "sha256": "475fe6c80d912a5b81b2b4d6bef140dbf443eac259e916905dc294b5b1a34083"
  },
  {
    "src": "/art/mascot_point.webp",
    "kind": "mascot",
    "width": 426,
    "height": 480,
    "hasAlpha": true,
    "sha256": "6f9646eee139a5a873081a8917c937f1a3ff1e440cd5337dfa0396d97170979a"
  },
  {
    "src": "/art/mascot_think.webp",
    "kind": "mascot",
    "width": 317,
    "height": 480,
    "hasAlpha": true,
    "sha256": "4fffe68b70c590c3210feb7d62cbd66ba3801ec9ba0e78aa0776f3df0d75f27a"
  },
  {
    "src": "/art/mascot_wave.webp",
    "kind": "mascot",
    "width": 406,
    "height": 480,
    "hasAlpha": true,
    "sha256": "8d8f53451f52d381af726c703fe72f1c51fe772d539d9f4f9960461531874b12"
  },
  {
    "src": "/art/pencil_bundle_3.webp",
    "kind": "bundle",
    "width": 100,
    "height": 420,
    "hasAlpha": true,
    "sha256": "5cae8bb2cec89e049c5d83a68d4fb6ef776a62e33a22c814bdf605e2704fbadd"
  },
  {
    "src": "/art/pencil_bundle_4.webp",
    "kind": "bundle",
    "width": 138,
    "height": 420,
    "hasAlpha": true,
    "sha256": "6eba44eb1c3bdb52770082dfbe4bc8521f2f633eca356589fd3d2c75905d1c9e"
  },
  {
    "src": "/art/pencil_bundle_5.webp",
    "kind": "bundle",
    "width": 144,
    "height": 420,
    "hasAlpha": true,
    "sha256": "b68251ea12c34f7968b3f2ef0a23a4b838c6715ca85ad693adb7597b4b40f1ce"
  },
  {
    "src": "/art/scene_bakery.webp",
    "kind": "backdrop",
    "width": 1344,
    "height": 576,
    "hasAlpha": true,
    "sha256": "589f06c026b42f1edd687027e2022743ec3d06748eb237be8d7355339cb49da5"
  },
  {
    "src": "/art/scene_fruit.webp",
    "kind": "backdrop",
    "width": 1344,
    "height": 576,
    "hasAlpha": true,
    "sha256": "994b71e16652c5d0e5c59e64408b542234b920c4e570df1650ffb09d3dfba5ff"
  },
  {
    "src": "/art/scene_stationery.webp",
    "kind": "backdrop",
    "width": 1344,
    "height": 576,
    "hasAlpha": true,
    "sha256": "dc610fe0c733505dd659330d7f2d0ce101a98fdee75dcf65f114ce89b57bbf45"
  },
  {
    "src": "/art/scene_store.webp",
    "kind": "backdrop",
    "width": 1344,
    "height": 576,
    "hasAlpha": true,
    "sha256": "8e2d721a5047a9fdc0c0974933ed0952850987e9ed827f38687c89eb08a0139f"
  },
  {
    "src": "/art/shelf.webp",
    "kind": "backdrop",
    "width": 1395,
    "height": 83,
    "hasAlpha": true,
    "sha256": "326de5b4303eb3cd806ee738a04ce8276844906a2c8a0e1280245bcc34575159"
  },
  {
    "src": "/art/table_wood.webp",
    "kind": "backdrop",
    "width": 1344,
    "height": 576,
    "hasAlpha": true,
    "sha256": "71f1485697a67c6682edd10318f9f99da8e8ea149e407a3a49aa517fbda979b3"
  }
]);

/** 안전 카드는 기존 매니페스트를 그대로 참조한다(중복 등록 없음). */
export const SAFETY_CARD_SOURCE = deepFreeze({"domain":"safety","manifest":"src/ui/picture/visual_cards_manifest.json"});
