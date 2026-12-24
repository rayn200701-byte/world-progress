/* 地球首頁用的資料。只新增，不改動其他資料檔。
   earth.at：七個地區的標示位置；海岸線在 coast.js
   criteria：六個階段的判斷標準
   sets：跨領域集合，由既有主題組成
   新的 links、chains 屬於編輯判斷 */
WP.criteria = { T:['知道原理','實驗室做得到','能運作的樣機或早期試驗','試產、三期試驗或示範場域','有付費客戶與正式許可','成為日常或產業標準'],
 R:['有人提出，還沒有模型','有可以檢驗的理論','有初步證據','其他團隊重做成功，或有多種資料支持','多數專家接受','寫進教科書'] };
WP.sets = [
 { id:'ict', name:'資訊與通訊', en:'Information and communication', line:'運算、傳輸與內容散布在不同領域，這裡放在一起看。', topics:['chips','datacenter','quantum','satnet','llm','agents','smartgrid','streaming','ecommerce'] },
 { id:'food', name:'農業與食品', en:'Agriculture and food', line:'糧食同時牽涉土壤、昆蟲、基因、水與物流。', topics:['agri','botany','microbio','entomology','geneedit','synbio','biomfg','water','uncrewed'] }
];
[['flapping','robocontrol','機體太小又不穩定，需要更省電的飛行控制','C'],['geneedit','agri','改良作物的營養、抗旱與抗病','A'],['agents','robocontrol','把任務拆成步驟，再交給機器人執行','C'],['robocontrol','indrobot','控制變好，機器人能接手更多工序','C'],['ssb','storage','成本若能下降，也可用在電網儲能','C'],['nano','storage','奈米材料改善電極的容量與壽命','B']]
 .forEach(([a, b, why, ev]) => WP.links.push({ id:WP.links.length, a, b, why, ev }));
WP.chains.push(
 { name:'由昆蟲飛行到機器人', path:['entomology','locomotion','insect','flapping','robocontrol'] },
 { name:'由基因編輯到醫療與農業', path:['microbio','geneedit','precision'], also:['geneedit','agri'] },
 { name:'由 AI 到自動化工業', path:['llm','agents','robocontrol','indrobot','darkfactory'] },
 { name:'由材料科學到電動交通', path:['chemistry','nano','storage','ev'] });
WP.earth = {"at":{"us":[39,-98],"cn":[35,103],"jp":[36.5,138],"kr":[36.4,127.9],"tw":[23.7,121],"eu":[49,10],"in":[22,79]}};
