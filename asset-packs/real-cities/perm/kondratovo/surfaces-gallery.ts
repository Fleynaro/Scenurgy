import type { GalleryBuilder,GalleryField,GalleryModel,GalleryValues } from "@scenurgy/asset-sdk";
import {parkingPoseGuides} from "./parking-guides";
import {ownedNorthernStreet} from "./chunks/15-21490-9902/reviewed-corridor";
import {ownedNorthernApron} from "./chunks/15-21490-9902/public-parking-apron";
import {districtOverview} from "./area/overview";
import {fixedStreetCamera} from "./camera-catalog";
export {surveyViews} from "./camera-catalog";
import {originalContext} from "./reference/north-context";
import { neutralPreviewGround } from "./preview-ground";
import { survey } from "./chunks/15-21490-9903/streets/survey";
import { buildSurfaces, type StreetLod } from "./street-surface";
import { nativeModel,obliqueCamera } from "./native-frame";
const field:GalleryField={key:"lod",kind:"select",label:"Detail",group:"Representation",options:[
 {value:"near",label:"Near"},{value:"mid",label:"Mid"},{value:"far",label:"Far"}]};
const fields:readonly GalleryField[]=[field,{key:"archiveBuildings",kind:"select",label:"Непроработанные дома по карте",group:"Район",options:[{value:"on",label:"Показать серые объёмы"},{value:"off",label:"Только проработанные дома"}]},{key:"heightMode",kind:"select",label:"Высоты зданий",group:"Съёмка",options:[{value:"panorama",label:"Уточнено по панорамам"},{value:"archive",label:"Высоты карты (сравнение)"}]},{key:"view",kind:"select",label:"Camera",group:"View",options:[
 {value:"marketLawn",label:"Камская · зелёный островок у перехода"},
 {value:"northeastTwo",label:"Северо-восток · дома №41 и №45"}, {value:"northwestLogHip",label:"Северо-запад · сруб и дом №15А"}, {value:"eastOrange",label:"Восток · низкий оранжевый павильон"}, {value:"centralX",label:"Центральная · пешеходная ограда"}, {value:"kamaArrow",label:"Камская · полосы и стрелки"},
 {value:"marketForecourt",label:"Камская · размеченная парковка"}, {value:"marketForecourtDebug",label:"Камская · проверка парковочных меток"}, {value:"storeSideBays",label:"Камская · парковочные карманы у кирпичной стены"}, {value:"northwestBlueRed",label:"Северо-запад · крыши домов №64 и №13А"}, {value:"northwestGreen",label:"Северо-запад · крыша дома №18"},
 {value:"marketSignal",label:"Камская · светофор у павильонов"},{value:"marketSignalWide",label:"Камская · вид вдоль перехода"},{value:"kamaNewZebra",label:"Камская · переход с боковым карманом"},{value:"centralMouth",label:"Центральная · косой переход"},{value:"northwestSeven",label:"Северо-запад · дома №7 и №7А"},{value:"southCrossWhite",label:"Садовое Кольцо · белый переход 2025"},{value:"southCrossFaded",label:"Садовое Кольцо · переход у поворота"},{value:"blueNorth",label:"Север · павильон с синей кровлей"},{value:"outerWest",label:"Запад · дома №48 и №50"},{value:"eastRoofs",label:"Центральная · силуэты кровель"},{value:"darkPavilion",label:"Культуры · тёмный павильон"},{value:"westHousing",label:"Западный квартал · дома 20 и 39/1"},{value:"garageStreet",label:"Северный квартал · гаражный ряд"},{value:"grocer31",label:"Садовое Кольцо · магазин 3/1"},{value:"eastCafe",label:"Культуры · соседние кафе 2Б"},{value:"centralRetail",label:"Торговая улица · дома 5/1 и 5А"},{value:"centralKiosks",label:"Торговая улица · 3А и киоск"},{value:"kamaShops",label:"Камская · три фасада у перекрёстка"},{value:"kamaMarket",label:"Камская · павильоны"},{value:"roof17",label:"Южный квартал · крыша №17"},{value:"parkingSite",label:"Карман у дома 6А"},{value:"parking",label:"Парковка · проверка меток"},{value:"grocery",label:"Магазин 1Г · с улицы"},{value:"twoA",label:"Дом №2А · угловой фасад"},{value:"eastBlock",label:"Восточная улица · дома №3 и №4"},{value:"kiosk",label:"Карла Маркса · уличная тумба"},{value:"frontages",label:"Линия проработанных домов"},{value:"overview",label:"Весь отмеченный район"},{value:"street",label:"Public panorama: along Karl Marx"},
 {value:"school",label:"Public panorama: arts school and residential wings"},{value:"original",label:"Исходный снимок пользователя"}]},
 {key:"northContext",kind:"select",label:"Уличная реконструкция исходной панорамы",group:"View",options:[{value:"off",label:"Обычные покрытия карты"},{value:"on",label:"Добавить уличную съёмку"}]}];
export const sourceCards:readonly GalleryBuilder[] = [
 {id:"perm-kondratovo-road-survey",name:"Карла Маркса · дороги и тротуары",description:"Physical street centrelines, surfaced footways and recorded crossings, locally measured in plan.",
 category:"Пермь / Кондратово / Улица",tags:["Kondratovo","Perm","Кондратово","дороги"],fields:[],presets:[
 {name:"Проезжая часть и дорожки",description:"Independent physical source features, not a single surface slab.",values:{}}],build:()=>nativeModel(buildSurfaces(survey,"streets"))},
 {id:"perm-kondratovo-lawn-survey",name:"Карла Маркса · газоны",description:"Clipped mapped vegetation polygons preserve irregular islands and their holes.",
 category:"Пермь / Кондратово / Озеленение",tags:["Perm","lawn","газоны"],fields:[],presets:[
 {name:"Газоны участка",description:"Only the captured outline lobe inside this section.",values:{}}],build:()=>nativeModel(buildSurfaces(survey,"green"))}
];
/** Public panorama camera heights are estimates, unlike the stored horizontal capture positions.
 * Horizontal and vertical FOV agree exactly at the reference's 480:306 aspect ratio; Models
 * correctly reveals more or less at the sides when the user's viewport is a different shape. */

/** @param furniture Pack-local dressing, preserving the stable origin even when a mesh spans a tile.
 * @returns Scene entry for this exact street; camera presets never change the placement algorithm. */
export function streetCard(furniture?:(lod:StreetLod,mode?:"panorama"|"archive")=>GalleryModel,regional?:(v:GalleryValues)=>GalleryModel):GalleryBuilder{
 function build(v:GalleryValues):GalleryModel{
  const lod=v.lod==="near"||v.lod==="far"?v.lod:"mid",road=buildSurfaces(survey,undefined,lod),extras=furniture?.(lod,v.heightMode==="archive"?"archive":"panorama");
  const ref=v.northContext==="on"?originalContext(lod,!regional,!regional):undefined;
  const apron=regional?ownedNorthernApron():undefined;
  const area=regional?.(v);
  const pieces=[...(regional?ownedNorthernStreet(lod).meshes:[]),...((v.view==="parking"||v.view==="marketForecourtDebug")?parkingPoseGuides():[]),...(apron?[apron]:[]),...road.meshes,...(extras?.meshes??[]),...(ref?.meshes??[]),...(area?.meshes??[])],support=neutralPreviewGround(pieces);
  return {...nativeModel({meshes:[support,...pieces]}),facts:{...road.facts,...extras?.facts,...ref?.facts,...area?.facts,
   "Height display":v.heightMode==="archive"?"Archived source extrusions":"Panorama-refined elevations only where independently corroborated; archive retained",
   "Outside surveyed strip":regional?"Neutral presentation support under the public mapped geography of four source chunks; the support itself is not surveyed.":"Neutral presentation support only, not mapped street or vegetation",
   "Map -> native frame":"east/up/north -> east/up/south; clockwise geographic heading; no mirrored street",
   "Panorama views":"Original at A in 9902; two alternative public stations in 9903; estimated camera heights, constant ground datum"},
   stage:{profile:"landscape",floor:"none",sky:"day",intensity:.95,cameraNear:v.view==="overview"||v.view==="frontages"?2:.55,atmosphere:{phase:.03,visibility:v.view==="overview"?13000:3200,cloudCover:v.view==="overview"?.28:.97},
   camera:fixedStreetCamera(v.view)??(regional?districtOverview(support):obliqueCamera(support))}};
 }
 return {id:"perm-kondratovo-karl-marx",name:"Кондратово · район и ул. Карла Маркса",description:"Отмеченная область Кондратово в одной сцене: четыре исходных чанка, общая метрическая привязка. Светло-серый объём означает только оболочку карты; отдельные цветные дома сверены с панорамами.",
 category:"Пермь / Кондратово",tags:["Perm","Пермь","Карла Маркса","Кондратово","real street"],featured:true,fields,previousSettings:[{fields:fields.filter(f=>f.key!=="archiveBuildings"),additions:{archiveBuildings:"on"}}],
 presets:[{name:"Весь Кондратовский участок",description:"Красный контур целиком в одной сцене: серые объёмы по карте и отдельно проработанные здания.",values:{lod:"near",view:"overview",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Застройка Карла Маркса",description:"Обзор непрерывной застройки у подробного участка, на фоне всего района, без подмены исходных координат.",values:{lod:"near",view:"frontages",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Камская · зелёный островок у перехода",description:"Форма газона взята из карты; по открытой уличной панораме 2025 года восстановлена только видимая дуга невысокой ограды.",values:{lod:"near",view:"marketLawn",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Северо-восток · дома №41 и №45",description:"Два отдельных дома с одной реальной уличной точки. Охристая высокая вальма и светлый фронтон; исходную высоту карты можно сравнить отдельно.",values:{lod:"near",view:"northeastTwo",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Северо-запад · сруб и дом №15А",description:"Общий ракурс из архивной точки: тёсаные брёвна на одном доме, зелёная высокая крыша на другом.",values:{lod:"near",view:"northwestLogHip",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Восток · низкий оранжевый павильон",description:"Штатный уличный ракурс. На исходной карте три метра, без добавленного второго этажа.",values:{lod:"near",view:"eastOrange",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Центральная · пешеходная ограда",description:"Ракурс поперёк устья с разметкой и открытой оградой обычной улицы.",values:{lod:"near",view:"centralX",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Камская · полосы и стрелки",description:"Конкретное направление вдоль улицы: стрелки, границы полос и примыкание; только подтверждённые фрагменты.",values:{lod:"near",view:"kamaArrow",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Камская · размеченная парковка",description:"Два выцветших знака доступной парковки и три черты внутри настоящего картографического контура. Это не схема свободных мест.",values:{lod:"near",view:"marketForecourt",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Камская · проверка парковочных меток",description:"Та же точка. Синим показаны только две зарезервированные метки; их нельзя использовать для автоматической расстановки машин.",values:{lod:"near",view:"marketForecourtDebug",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Камская · парковочные карманы у кирпичной стены",description:"Соседняя площадка не объединена с размеченной парковкой: она привязана к реальной стене и подъездной дороге.",values:{lod:"near",view:"storeSideBays",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Северо-запад · крыши домов №64 и №13А",description:"Две разные кровли с одного архивного пункта; нижние закрытые части фасадов не дофантазированы.",values:{lod:"near",view:"northwestBlueRed",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Северо-запад · крыша дома №18",description:"Зелёный скат из архивного ракурса. План из исходной карты оставлен без изменений.",values:{lod:"near",view:"northwestGreen",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Камская · светофор у павильонов",description:"Реальный фотографический пункт 2025 года. Одна наблюдаемая стойка, транспортные и пешеходные линзы; это снимок состояния, не действующий режим регулирования.",values:{lod:"near",view:"marketSignal",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Камская · вид вдоль перехода",description:"Та же стойка на обычном общественном переходе с более дальнего уличного ракурса.",values:{lod:"near",view:"marketSignalWide",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Камская · переход с боковым карманом",description:"Рисунок отдельного перехода и примыкание дороги по архивным уличным кадрам.",values:{lod:"near",view:"kamaNewZebra",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Центральная · косой переход",description:"Закруглённая кромка устья и косая разметка. Исходные размеры домов не изменены.",values:{lod:"near",view:"centralMouth",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Северо-запад · дома №7 и №7А",description:"Две разные частные кровли; высота каждой уточнена отдельно, без создания одинакового типового дома.",values:{lod:"near",view:"northwestSeven",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Садовое Кольцо · белый переход 2025",description:"Обычная белая зебра и отдельный шахматный рисунок, проверены по панорамам 2025 года. Высота неровности не измерена.",values:{lod:"near",view:"southCrossWhite",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Садовое Кольцо · переход у поворота",description:"Другая поперечная разметка на фото 2023 года: выцветшие жёлтые и белые полосы. Состояние сегодня неизвестно.",values:{lod:"near",view:"southCrossFaded",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Север · павильон с синей кровлей",description:"Отдельный небольшой торговый павильон. Число домов в районе не меняет его исходный контур.",values:{lod:"near",view:"blueNorth",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Запад · дома №48 и №50",description:"Две разные архивные группы. Показаны подтверждённые уличные стороны и кровли, не скрытые части дворов.",values:{lod:"near",view:"outerWest",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Центральная · силуэты кровель",description:"Общая точка уличной съёмки на две независимые модели. Нижние фасады за естественным экраном не дорисованы как достоверные.",values:{lod:"near",view:"eastRoofs",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Культуры · тёмный павильон",description:"Наружная геометрия небольшого павильона и его положение в общей улице.",values:{lod:"near",view:"darkPavilion",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Западный квартал · дома 20 и 39/1",description:"Два отдельных дома с одной точки уличной съёмки: кирпичный объём с высокой вальмой и соседняя кровля. В исходной карте высоты неизвестны.",values:{lod:"near",view:"westHousing",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Северный квартал · гаражный ряд",description:"Уличный вид на несколько секций реального ряда, за которым стоит следующий отдельный корпус.",values:{lod:"near",view:"garageStreet",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Садовое Кольцо · магазин 3/1",description:"Уличная станция из наблюдения торгового фасада 2023 года.",values:{lod:"near",view:"grocer31",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Культуры · соседние кафе 2Б",description:"Две разные группы нанесены на свои контуры и показаны вместе с архивной уличной позиции.",values:{lod:"near",view:"eastCafe",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Торговая улица · дома 5/1 и 5А",description:"Две отдельные наружные модели с положения общей уличной панорамы.",values:{lod:"near",view:"centralRetail",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Торговая улица · 3А и киоск",description:"Зелёная облицовка и отдельный малый павильон с тротуара.",values:{lod:"near",view:"centralKiosks",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Камская · три фасада у перекрёстка",description:"Три самостоятельных адреса с широкой исходной уличной позиции, без переноса зданий к камере.",values:{lod:"near",view:"kamaShops",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Камская · павильоны",description:"Ряд магазинов и отдельных павильонов с соседней реальной уличной станции; версия 2025 года.",values:{lod:"near",view:"kamaMarket",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Южный квартал · крыша №17",description:"Два ската и вальма у фронтона проверены по трём уличным проекциям; этот угол снят из западной станции.",values:{lod:"near",view:"roof17",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Карман у дома 6А",description:"Обычный вид, без машин и диагностической разметки, с той же камеры, что и проверка меток.",values:{lod:"near",view:"parkingSite",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Парковка · проверка меток",description:"Только проверочный ракурс. Бирюзовые стрелки показывают положение и оценку поворота, оранжевая требует проверки. Это не дорожная разметка; в обычном виде метки скрыты.",values:{lod:"near",view:"parking",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Магазин 1Г · с улицы",description:"Юго-восточный фасад общественного магазина. Положение, направление и фокус взяты из публичной архивной станции 15 сентября 2025 года.",values:{lod:"near",view:"grocery",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Дом №2А · угловой фасад",description:"Обе грани здания на одной публичной панораме; ракурс с улицы, настоящий контур и высота проверки.",values:{lod:"near",view:"twoA",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Восточная улица · дома №3 и №4",description:"Два отдельных адресных фасада с одной публичной станции. Общий ракурс охватывает обе стороны улицы.",values:{lod:"near",view:"eastBlock",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Участок улицы",description:"Прежняя ссылка на обзор; открывает тот же объединённый район.",values:{lod:"near",view:"overview",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"С тротуара",description:"Обзор вдоль улицы: реальная публичная станция панорамы B.",values:{lod:"near",view:"street",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Школа искусств · с улицы",description:"Общий фасад с публичной станции E; это не схема учреждения.",values:{lod:"near",view:"school",northContext:"off",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Тумба и фасады с улицы",description:"Вид со второй реальной станции: отдельный островок с уличным объектом и фасады вдоль правой обочины.",values:{lod:"near",view:"kiosk",northContext:"on",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Исходная панорама",description:"Точка присланного фото. Направление восстановлено из оригинала; фон 9902 отключается отдельно.",values:{lod:"near",view:"original",northContext:"on",heightMode:"panorama",archiveBuildings:"on"}},
 {name:"Исходная · высоты карты",description:"Та же станция, объектив и уличная обстановка; нетронутые архивные высоты для сравнения.",values:{lod:"near",view:"original",northContext:"on",heightMode:"archive",archiveBuildings:"on"}}],build};
}
