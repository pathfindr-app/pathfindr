/* Editorial entry point. All map editing happens in the shared builder. */
(()=>{'use strict';
const list=document.getElementById('place-list');
for(const [index,place] of window.MauiHighlights.places.entries()){
 const card=document.createElement('article');card.className='place-card';
 const heading=document.createElement('div');heading.className='place-heading';
 const number=document.createElement('span');number.className='place-number';number.textContent=String(index+1).padStart(2,'0');
 const title=document.createElement('div');
 const region=document.createElement('small');region.textContent=place.region;
 const name=document.createElement('h3');name.textContent=place.label;
 title.append(region,name);heading.append(number,title);card.append(heading);
 const description=document.createElement('p');description.textContent=place.description;card.append(description);
 if(place.tip){const tip=document.createElement('p');tip.className='visit-note';tip.textContent=place.tip;card.append(tip);}
 if(/^https:\/\//.test(place.source)){const source=document.createElement('a');source.href=place.source;source.target='_blank';source.rel='noopener noreferrer';source.textContent='Visit information ↗';card.append(source);}
 list.append(card);
}
})();
