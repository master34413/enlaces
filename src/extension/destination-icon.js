import {colors} from '../collection-actions.js';
import {tr} from '../i18n.js';
import {icon} from '../icons.js';
import {isLater} from '../organize-later.js';

export function colorPicker(){
  return `<fieldset class="folder-tones"><legend>${tr('Color de tarjeta')}</legend>${Object.entries(colors).map(([color,label])=>`<label title="${label}"><input type="radio" name="tone" value="${color}" aria-label="${label}" ${color==='violeta'?'checked':''}>${destinationIcon({color})}</label>`).join('')}</fieldset>`;
}

const accents={azul:'blue',verde:'green',ambar:'amber',naranja:'orange',rosa:'pink',turquesa:'teal',violeta:'purple'};
const tones={blue:'#549cff',green:'#36b678',amber:'#dca42d',orange:'#ff993e',pink:'#ec699b',teal:'#34bca9',purple:'#aa83fb',gray:'#9094a1'};
export function destinationIcon(collection,space,quick=false){
  const later=quick||isLater(collection);
  const key=later?'orange':accents[collection?.color]||space?.folderColor;
  const tone=Object.hasOwn(tones,key)?tones[key]:tones.gray;
  return icon(later?'bookmark':'folder').replace('<svg ',`<svg data-symbol="${later?'bookmark':'folder'}" style="color:light-dark(color-mix(in srgb,${tone} 65%,black),${tone})" `);
}
