"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const ui = document.createElement("section");
  ui.id = "lyrionView"; ui.hidden = true; ui.setAttribute("aria-label", "Lyrion playback");
  ui.innerHTML = `
    <div id="lyrionPlayerBar" class="roonZoneBar"><label for="lyrionPlayer" class="roonZoneLabel">Lyrion Player</label><select id="lyrionPlayer"><option value="">Choose a Player</option></select><span class="lyrionChoices lyrionRefreshChoice"><button id="lyrionRefresh" type="button">Refresh Players</button></span></div>
    <p id="lyrionMessage" role="status" aria-live="polite"></p>
    <section class="panel lyrionHome" id="lyrionHomeView" aria-label="Lyrion home">
      <div class="lyrionHomeHead"><p class="eyebrow">Lyrion</p><h2>Home</h2><p class="pageIntro">What the selected Lyrion player can play: albums recently added to the Lyrion library, the favorites saved in Lyrion, and every source this player reports. Pick an album or favorite to play it, or a source to browse it under Sources.</p></div>
      <section class="lyrionShelf" aria-labelledby="lyrionNewMusicHeading"><div class="lyrionShelfHead"><h3 class="panelFoldHeading" id="lyrionNewMusicHeading"><button type="button" class="panelFold" data-fold-key="lyrion.newMusic" aria-controls="lyrionNewMusicBody" aria-expanded="true"><span class="panelFoldCaret" aria-hidden="true">▾</span>New Music</button></h3><button id="lyrionNewMusicMore" type="button">More</button></div><div id="lyrionNewMusicBody"><p id="lyrionNewMusicStatus" class="muted" role="status" hidden></p><ul id="lyrionNewMusic" class="lyrionShelfRow"></ul></div></section>
      <section class="lyrionShelf" aria-labelledby="lyrionRadiosHeading"><div class="lyrionShelfHead"><h3 class="panelFoldHeading" id="lyrionRadiosHeading"><button type="button" class="panelFold" data-fold-key="lyrion.favorites" aria-controls="lyrionRadiosBody" aria-expanded="true"><span class="panelFoldCaret" aria-hidden="true">▾</span>Favorites</button></h3></div><div id="lyrionRadiosBody"><p id="lyrionRadiosStatus" class="muted" role="status" hidden></p><ul id="lyrionRadios" class="lyrionShelfRow"></ul></div></section>
      <section class="lyrionShelf" aria-labelledby="lyrionExploreHeading"><div class="lyrionShelfHead"><h3 class="panelFoldHeading" id="lyrionExploreHeading"><button type="button" class="panelFold" data-fold-key="lyrion.explore" aria-controls="lyrionExploreBody" aria-expanded="true"><span class="panelFoldCaret" aria-hidden="true">▾</span>Explore</button></h3></div><div id="lyrionExploreBody"><p id="lyrionExploreStatus" class="muted" role="status" hidden></p><ul id="lyrionExplore" class="lyrionExploreGrid"></ul></div></section>
    </section>
    <section class="panel lyrionNow" id="lyrionNow" aria-label="Lyrion now playing">
      <img id="lyrionBackdrop" class="lyrionBackdrop" alt="" aria-hidden="true" hidden>
      <div class="lyrionStageBar"><button id="lyrionFullscreen" type="button" aria-controls="lyrionNow" aria-pressed="false">Fullscreen</button></div>
      <div class="lyrionNowDetails lyrionRail"><p class="eyebrow">Now Playing</p><h2 id="lyrionTitle">Choose Your Lyrion Player</h2><p id="lyrionArtist"></p><dl id="lyrionDetails" class="lyrionDetails" hidden></dl><div id="lyrionVolume" class="nowVolume" hidden></div><section id="lyrionSxm" class="lyrionSxm" aria-label="SiriusXM program information" hidden></section><section id="lyrionSystem" class="lyrionSystem" hidden><h3>System</h3><div id="lyrionTemps" class="lyrionTemps" hidden><span id="lyrionTempCpuChip" class="pcTempChip"><span>CPU</span><strong id="lyrionTempCpu">--</strong></span><span id="lyrionTempGpuChip" class="pcTempChip"><span>GPU</span><strong id="lyrionTempGpu">--</strong></span></div><div id="lyrionConnections" class="fullscreenConnectionStatus lyrionConnections" aria-label="Lyrion player and server" hidden></div></section></div>
      <div class="lyrionArtworkLane"><img id="lyrionCover" class="lyrionCover" alt="" hidden><p class="lyrionArtEmpty muted">Artwork will appear here</p><div id="lyrionPlayback" class="playbackStrip"><p id="lyrionChain">Lyrion</p><p id="lyrionHqplayer" class="playbackStripSignal" hidden></p><p id="lyrionRating" class="nowRating" hidden></p></div><p id="lyrionStageQueue" class="muted"></p><footer class="lyrionStageFooter"><div class="lyrionActions"><button class="transportButton" data-lyrion-control="previous" title="Previous" aria-label="Previous"><svg class="transportIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h2v14H6zM20 5v14L9 12z"/></svg></button><button class="transportButton transportButton--main" data-lyrion-control="playpause" title="Play or pause" aria-label="Play or pause"><svg class="transportIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5v14l9-7zM14 5h3v14h-3zM19 5h3v14h-3z"/></svg></button><button class="transportButton transportButton--minor" data-lyrion-control="stop" title="Stop" aria-label="Stop"><svg class="transportIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6h12v12H6z"/></svg></button><button class="transportButton" data-lyrion-control="next" title="Next" aria-label="Next"><svg class="transportIcon" viewBox="0 0 24 24" aria-hidden="true"><path d="M16 5h2v14h-2zM4 5v14l11-7z"/></svg></button></div><p id="lyrionStageMessage" role="status" aria-live="polite" hidden></p><input id="lyrionProgress" type="range" min="0" max="1" step="1" value="0" aria-label="Playback position" disabled><p id="lyrionTime" class="muted"></p></footer></div>
      <section id="lyrionStageFavorites" class="lyrionRail" aria-labelledby="lyrionStageFavoritesHeading" hidden><h3 id="lyrionStageFavoritesHeading">Favorite Channels</h3><div id="lyrionStageChannels" class="lyrionStageChannels"></div></section>
    </section>
    <section class="panel lyrionFavorites" aria-labelledby="lyrionFavoritesHeading">
      <div class="lyrionToolbar"><h2 id="lyrionFavoritesHeading">Favorite SiriusXM Channels</h2><button id="lyrionFindChannels" type="button">Browse SiriusXM</button></div>
      <p class="muted">Save channels from SiriusXM browse or search. Your favorites stay saved in Rabbit Hole across devices and restarts.</p>
      <ul id="lyrionFavorites" class="lyrionFavoriteList"></ul>
    </section>
    <section class="panel" aria-labelledby="lyrionShowsHeading">
      <h2 id="lyrionShowsHeading">SiriusXM Shows on Demand</h2>
      <p class="muted">Find a show, browse its episodes, then play through your selected Lyrion player. Play now replaces its queue.</p>
      <form id="lyrionShowsSearch" class="lyrionToolbar"><label for="lyrionShowsQuery">Show Name</label><input id="lyrionShowsQuery" type="search" value="Diplo" placeholder="Diplo, Rules Don’t Apply…" required maxlength="200"><button type="submit">Find Shows</button><button id="lyrionShowsBack" type="button" hidden>Back to Results</button></form>
      <p id="lyrionShowsStatus" class="muted" role="status" aria-live="polite">Search SiriusXM’s shows and available episodes.</p>
      <ul id="lyrionShowsResults" class="lyrionList"></ul>
    </section>
    <section class="panel" id="lyrionArtists" aria-labelledby="lyrionArtistsHeading">
      <h2 id="lyrionArtistsHeading">Artist Stations</h2>
      <p class="muted">Personalized radio from SiriusXM, based on an artist. Play station replaces the queue and keeps adding songs while you listen.</p>
      <h3>Favorite Artist Stations</h3><p class="muted">Saved in Rabbit Hole across devices and restarts.</p><ul id="lyrionArtistFavorites" class="lyrionFavoriteList"></ul><p id="lyrionArtistFavoritesStatus" role="status" aria-live="polite"></p>
      <form id="lyrionArtistSearch" class="lyrionToolbar"><label for="lyrionArtistQuery">Artist</label><input id="lyrionArtistQuery" type="search" required maxlength="200" placeholder="Steve Aoki, Armin van Buuren, John Mayer…"><button type="submit">Find Stations</button><button id="lyrionArtistLibrary" type="button">My Stations</button></form>
      <div id="lyrionArtistShortcuts" class="lyrionChoices" role="group" aria-label="Artist search shortcuts"></div>
      <p id="lyrionArtistStatus" class="muted" role="status" aria-live="polite">Search an artist or browse stations saved in your SiriusXM library.</p>
      <div class="lyrionToolbar"><p id="lyrionArtistSession" role="status" aria-live="polite"></p><button id="lyrionArtistSaveCurrent" type="button" hidden>Favorite This Station</button><button id="lyrionArtistStop" type="button" hidden>Stop Adding Songs</button></div>
      <ul id="lyrionArtistResults" class="lyrionFavoriteList"></ul>
    </section>
    <section class="panel" id="lyrionXtra" aria-labelledby="lyrionXtraHeading">
      <h2 id="lyrionXtraHeading">SiriusXM Xtra Channels</h2>
      <p class="muted">Find music for a mood or activity. Play channel replaces your selected player’s queue and keeps adding songs while you listen.</p>
      <h3>Favorite Xtra Channels</h3><p class="muted">Saved in Rabbit Hole across devices and restarts.</p>
      <ul id="lyrionXtraFavorites" class="lyrionFavoriteList"></ul><p id="lyrionXtraFavoritesStatus" role="status" aria-live="polite"></p>
      <form id="lyrionXtraSearch" class="lyrionToolbar"><label for="lyrionXtraQuery">Channel Name or Mood</label><input id="lyrionXtraQuery" type="search" required maxlength="200" placeholder="Zen, Chill Instrumental, Affirmations…"><button type="submit">Find Channels</button><button id="lyrionXtraBrowse" type="button">Browse All Xtra Channels</button></form>
      <div id="lyrionXtraShortcuts" class="lyrionChoices" role="group" aria-label="Xtra channel search shortcuts"></div>
      <p id="lyrionXtraStatus" class="muted" role="status" aria-live="polite">Search for an Xtra channel or browse the catalog.</p>
      <div class="lyrionToolbar"><p id="lyrionXtraSession" role="status" aria-live="polite"></p><button id="lyrionXtraSaveCurrent" type="button" hidden>Favorite This Channel</button><button id="lyrionXtraStop" type="button" hidden>Stop Adding Songs</button></div>
      <ul id="lyrionXtraResults" class="lyrionFavoriteList"></ul>
    </section>
    <div class="lyrionColumns">
      <section class="panel"><div class="lyrionSourcesHead"><div class="queueViewHeader"><div><p class="eyebrow">Lyrion</p><h2>Sources & Discovery</h2><p class="muted">Browse and search everything this Lyrion server can play.</p></div></div><details class="lyrionSetup" id="lyrionSetup"><summary>Setup</summary><ul><li><a href="/soundcloud-setup.html">Connect SoundCloud Playlists</a></li><li><a href="/siriusxm-setup.html">SiriusXM Metadata</a></li></ul></details></div><div class="lyrionToolbar lyrionSourceRow"><button type="button" id="lyrionSourceToggle" class="resultsToggle panelFold" data-fold-label="Sources" aria-expanded="true" aria-controls="lyrionSourceChoices" title="Hide the sources"><span class="panelFoldCaret" aria-hidden="true">&#9662;</span>Sources</button><select id="lyrionSource"><option value="local">Local Library / NAS</option></select></div>
      <form id="lyrionSearch" class="lyrionToolbar"><input id="lyrionQuery" type="search" aria-label="Search" placeholder="Artist, track or channel"><button type="submit">Search Source</button><button id="lyrionSearchAll" type="button">Search All Sources</button></form>
      <div class="lyrionToolbar"><button type="button" id="lyrionResultsToggle" class="resultsToggle panelFold" data-fold-label="Browse" aria-expanded="true" aria-controls="lyrionResultsBody" title="Hide the source list"><span class="panelFoldCaret" aria-hidden="true">&#9662;</span>Browse</button><button id="lyrionBack" type="button" disabled>Back</button><button id="lyrionHome" type="button">Browse Source</button><span id="lyrionBrowseTitle" class="muted"></span></div>
      <div id="lyrionResultsBody"><ul id="lyrionResults" class="lyrionResultList"></ul><button id="lyrionMore" type="button" hidden>Load More</button></div>
      </section>
      <section class="panel"><div class="lyrionToolbar lyrionQueueHead"><div class="queueViewHeader"><div><p class="eyebrow">Lyrion</p><h2>Queue</h2><p class="muted">Live Lyrion queue for the selected player.</p></div></div><button data-lyrion-control="clear">Clear Queue</button></div><p class="queueGestureHint">Tap a track to play from there.</p><div class="lyrionQueueFoldHead"><h3 class="panelFoldHeading"><button type="button" class="panelFold" data-fold-key="lyrion.queue" aria-controls="lyrionQueueFoldBody" aria-expanded="true"><span class="panelFoldCaret" aria-hidden="true">▾</span>Lyrion Queue</button></h3><span id="lyrionQueueCount" class="lyrionQueueCount"></span></div><div id="lyrionQueueFoldBody"><section class="liveQueue"><ol id="lyrionQueue"></ol></section><button id="lyrionQueueMore" type="button" hidden>Next Queue Page</button></div></section>
    </div>`;
  document.querySelector(".shell").append(ui);
  window.RabbitHoleViewControls?.applyFolds(ui);
  const bar = document.createElement("div"); bar.className = "playbackSystemBar";
  bar.innerHTML = `<label for="playbackSystem">Playback System</label><select id="playbackSystem"><option value="roon">Roon</option><option value="lyrion">Lyrion</option></select><span id="playbackSystemLinks" class="lyrionChoices" hidden></span>`;
  document.querySelector(".appHeader").after(bar);
  const hqplayerRow = document.createElement("div"); hqplayerRow.id = "hqplayerLinks"; hqplayerRow.className = "hqplayerLinksBar"; hqplayerRow.hidden = true;
  hqplayerRow.innerHTML = `<span class="hqplayerLinksLabel">HQPlayer</span><span id="hqplayerLinkList" class="lyrionChoices"></span>`;
  bar.after(hqplayerRow);
  function renderHqplayerLinks(links){
    $("hqplayerLinkList").replaceChildren(...links.map(link=>{const a=document.createElement("a");a.textContent=link.label+" ↗";a.href=link.url;a.target="_blank";a.rel="noopener noreferrer";return a;}));
    $("hqplayerLinks").hidden=!links.length;
  }
  async function loadHqplayerLinks(){
    try{const response=await fetch("/api/lyrion/hqplayer-links",{cache:"no-store"});renderHqplayerLinks(response.ok?(await response.json()).links||[]:[]);}catch{renderHqplayerLinks([]);}
  }
  function renderPlaybackLinks(links){
    $("playbackSystemLinks").replaceChildren(...links.map(link=>{const a=document.createElement("a");a.textContent=link.label+" ↗";a.href=link.url;a.target="_blank";a.rel="noopener noreferrer";return a;}));
    $("playbackSystemLinks").hidden=!links.length;
  }
  async function loadPlaybackLinks(){
    try{const response=await fetch("/api/lyrion/playback-links",{cache:"no-store"});renderPlaybackLinks(response.ok?(await response.json()).links||[]:[]);}catch{renderPlaybackLinks([]);}
  }
  let player = "", sources = [], favorites = [], browseRequest = {}, history = [], queueOffset = 0, epoch = 0, busy = false, polling = false;
  // Keep the existing controls and state; navigation only changes visibility.
  const queueHead=ui.querySelector(".lyrionQueueHead");
  $("lyrionHomeView").querySelector(".lyrionHomeHead").append(window.RabbitHoleViewControls.layoutSwitch({ key: "rabbitHole.layout.lyrionHome", name: "Lyrion Home", onChange: (layout) => $("lyrionHomeView").classList.toggle("lyrionHomeListView", layout === "list") }));
  $("lyrionBrowseTitle").after(window.RabbitHoleViewControls.layoutSwitch({ key: "rabbitHole.layout.lyrionBrowse", name: "Browse Results", defaultLayout: "list", onChange: (layout) => $("lyrionResultsBody").classList.toggle("lyrionResultsCardsView", layout === "cards") }));
  if(queueHead)queueHead.querySelector("[data-lyrion-control='clear']").before(window.RabbitHoleViewControls.layoutSwitch({ key: "rabbitHole.layout.lyrionQueue", name: "Queue", onChange: (layout) => queueHead.closest("section").classList.toggle("queueCardsView", layout === "cards") }));
  const tabDefinitions=[['home','Home',$('lyrionHomeView')],['now','Now Playing', $('lyrionNow')],['channels','Channels',ui.querySelector('.lyrionFavorites')],['shows','Shows',$('lyrionShowsHeading').closest('section')],['artists','Artist Stations',$('lyrionArtists')],['xtra','Xtra Channels',$('lyrionXtra')],['sources','Sources',ui.querySelector('.lyrionColumns > section')],['queue','Queue',ui.querySelector('.lyrionColumns > section:last-child')]];
  const tabs=document.createElement('nav');tabs.className='secondaryNav lyrionTabs';tabs.setAttribute('aria-label','Lyrion sections');tabs.innerHTML='<div class="lyrionTabsShell"><span class="secondaryNavLabel">Lyrion</span><div class="secondaryNavItems" role="tablist" aria-label="Lyrion sections"></div></div>';const tabItems=tabs.querySelector('.secondaryNavItems');
  $('lyrionMessage').before(tabs);
  const compact=document.createElement('div');compact.className='lyrionCompact';compact.hidden=true;
  compact.innerHTML='<button type="button" id="lyrionReturnNow">Now Playing</button><span id="lyrionCompactTitle"></span><button data-lyrion-control="play">Play</button><button data-lyrion-control="pause">Pause</button>';
  tabs.after(compact);
  let activeTab='now';
  function selectTab(id,focus=false){
    activeTab=tabDefinitions.some(t=>t[0]===id)?id:'now';
    for(const [key,,panel]of tabDefinitions){const selected=key===activeTab;panel.hidden=!selected;const b=$('lyrionTab-'+key);b.setAttribute('aria-selected',String(selected));b.tabIndex=selected?0:-1;if(selected&&focus)b.focus();}
    compact.hidden=activeTab==='now';
    try{localStorage.setItem('rabbitHole.lyrionTab',activeTab);}catch{}
  }
  for(const [id,label,panel]of tabDefinitions){
    const wrapper=document.createElement('section');wrapper.id='lyrionPanel-'+id;wrapper.setAttribute('role','tabpanel');wrapper.setAttribute('aria-labelledby','lyrionTab-'+id);wrapper.className='lyrionTabPanel';
    panel.before(wrapper);wrapper.append(panel);
    // The wrapper owns panel semantics; existing sections retain their layout.
    const b=document.createElement('button');b.type='button';b.id='lyrionTab-'+id;b.textContent=label;b.setAttribute('role','tab');b.setAttribute('aria-controls',wrapper.id);b.onclick=()=>{selectTab(id);if(id==='home'&&player)void loadHome();if(id==='now')void refreshLyrionSystem();};tabItems.append(b);
    const def=tabDefinitions.find(t=>t[0]===id);def[2]=wrapper;
  }
  const columns=ui.querySelector('.lyrionColumns');for(const child of [...columns.children])columns.before(child);columns.remove();
  tabs.addEventListener('keydown',e=>{const keys=['ArrowLeft','ArrowRight','Home','End'];if(!keys.includes(e.key))return;e.preventDefault();const i=tabDefinitions.findIndex(t=>t[0]===activeTab);const next=e.key==='Home'?0:e.key==='End'?tabDefinitions.length-1:(i+(e.key==='ArrowRight'?1:-1)+tabDefinitions.length)%tabDefinitions.length;selectTab(tabDefinitions[next][0],true);});
  $('lyrionReturnNow').onclick=()=>selectTab('now',true);
  const SIRIUSXM_TABS=['channels','shows','artists','xtra'];
  function syncSiriusXm(){
    const available=sources.some(source=>source.id==='siriusxm');
    for(const id of SIRIUSXM_TABS)$('lyrionTab-'+id).hidden=!available;
    $('lyrionStageFavorites').hidden=!available;
    if(!available&&SIRIUSXM_TABS.includes(activeTab))selectTab('now');
  }
  try{selectTab(localStorage.getItem('rabbitHole.lyrionTab')||'now');}catch{selectTab('now');}
  syncSiriusXm();
  function choices(selectId,label,openCard){
    const select=$(selectId),group=document.createElement('div');group.className='lyrionChoices';group.setAttribute('role','group');group.setAttribute('aria-label',label);select.after(group);select.hidden=true;
    const oldLabel=document.querySelector('label[for="'+selectId+'"]');if(oldLabel)oldLabel.hidden=true;
    const render=()=>{group.replaceChildren();for(const option of select.options){if(!option.value)continue;const b=document.createElement('button');b.type='button';b.textContent=option.textContent;b.setAttribute('aria-pressed',String(select.value===option.value));b.onclick=()=>{select.value=option.value;select.dispatchEvent(new Event('change'));render();};if(!openCard){group.append(b);continue;}const opener=document.createElement('button');opener.type='button';opener.className='playerCardOpen';opener.textContent='▸';opener.title=`${option.textContent} controls`;opener.setAttribute('aria-label',`Open ${option.textContent} controls`);const id=option.value;opener.onclick=()=>openCard(id);const pair=document.createElement('span');pair.className='choiceWithCard';pair.append(b,opener);group.append(pair);}};
    select.addEventListener('change',render);new MutationObserver(render).observe(select,{childList:true,subtree:true});render();return render;
  }
  const setupMenu=$("lyrionSetup");
  document.addEventListener("click",event=>{if(setupMenu.open&&!setupMenu.contains(event.target))setupMenu.open=false;});
  document.addEventListener("keydown",event=>{if(event.key==="Escape"&&setupMenu.open){setupMenu.open=false;setupMenu.querySelector("summary").focus();}});
  const renderSystemChoices=choices('playbackSystem','Playback System');
  const lyrionPlayerCard={system:"Lyrion",refreshMs:2000,
    name:id=>[...$("lyrionPlayer").options].find(o=>o.value===id)?.textContent||"",
    load:async id=>{const response=await fetch(`/api/lyrion/status?playerId=${encodeURIComponent(id)}`,{cache:"no-store"});const result=await response.json();if(!response.ok)throw new Error(result.error||"Lyrion request failed");return window.playerCardFromLyrion(result);},
    control:(id,action)=>cardPost("control",{playerId:id,action}),seek:(id,seconds)=>cardPost("seek",{playerId:id,seconds}),
    volume:(id,value)=>cardPost("volume",{playerId:id,value}),mute:(id,mute)=>cardPost("volume",{playerId:id,mute})};
  async function cardPost(route,body){const response=await fetch(`/api/lyrion/${route}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});const result=await response.json();if(!response.ok)throw new Error(result.error||"Lyrion request failed");return result;}
  const renderPlayerChoices=choices('lyrionPlayer','Lyrion Player',id=>window.openPlayerCard?.(lyrionPlayerCard,id));
  window.makePlayerCardTrigger?.($("lyrionCover"),()=>{if(player)window.openPlayerCard?.(lyrionPlayerCard,player);});$("lyrionPlayer").nextElementSibling.id="lyrionPlayerChoices";
  const renderSourceChoices=choices('lyrionSource','Music source');
  const sourceChoices=$("lyrionSource").nextElementSibling;sourceChoices.id="lyrionSourceChoices";
  const foldSources=folded=>{sourceChoices.classList.toggle("isFolded",folded);setPanelFolded("#lyrionSourceToggle",null,folded,"the sources");try{localStorage.setItem("rabbitHole.lyrionSourcesFolded",folded?"1":"0");}catch{}};
  $("lyrionSourceToggle").onclick=()=>foldSources(!sourceChoices.classList.contains("isFolded"));
  try{foldSources(localStorage.getItem("rabbitHole.lyrionSourcesFolded")==="1");}catch{foldSources(false);}
  const channelMetadata=new Map();let favoriteMetadataAt=0;
  const showTime=value=>value?new Date(value).toLocaleTimeString([],{hour:"numeric",minute:"2-digit",timeZoneName:"short"}):"";
  function programSummary(m){return [m?.currentShow?"Now: "+m.currentShow:"",m?.nextShow?"Next: "+m.nextShow+" · "+showTime(m.nextShowStart):""].filter(Boolean).join("\n");}
  async function refreshFavoriteMetadata(){
    if(Date.now()-favoriteMetadataAt<45000)return;favoriteMetadataAt=Date.now();
    await Promise.allSettled(favorites.map(async f=>{const match=f.title.match(/\((\d+)\)$/);const channel=match?match[1]:f.url.replace(/^sxm:/,"");const r=await fetch("/api/siriusxm/metadata?channel="+encodeURIComponent(channel));if(!r.ok)return;const data=await r.json();channelMetadata.set(f.id,data.metadata);}));renderFavorites();
  }
  const message = text => { $("lyrionMessage").textContent = text; $("lyrionStageMessage").textContent = text; };
  const stage=$("lyrionNow"), fullButton=$("lyrionFullscreen");
  stage.addEventListener("lyrion-track-details",event=>{enrichedDetails={key:detailKey(event.detail?.track),details:event.detail?.details||null};renderLyrionDetails(shownTrack,shownDuration,shownStatus);});
  let stageExpanded=false, nativeStage=false, inertBefore=[];
  const fullscreenElement=()=>document.fullscreenElement || document.webkitFullscreenElement;
  function expandStage(value) {
    if(stageExpanded===value)return;
    stageExpanded=value;
    stage.classList.toggle("lyrionNow--fullscreen",value);
    document.body.classList.toggle("lyrionFullscreenOpen",value);
    fullButton.textContent=value?"Exit fullscreen":"Fullscreen";
    fullButton.setAttribute("aria-pressed",String(value));
    $("lyrionStageMessage").hidden=!value;

    $("lyrionMessage").hidden=value;
    if(value){
      stage.setAttribute("role","dialog");stage.setAttribute("aria-modal","true");
      // Keep the existing live player in place; isolate only its surrounding UI.
      for(let node=stage;node.parentElement && node!==document.body;node=node.parentElement){
        for(const sibling of node.parentElement.children){
          if(sibling!==node){inertBefore.push([sibling,sibling.inert]);sibling.inert=true;}
        }
      }
    }else{
      stage.removeAttribute("role");stage.removeAttribute("aria-modal");
      for(const [element,inert] of inertBefore)element.inert=inert;
      inertBefore=[];
    }
    fullButton.focus({preventScroll:true});
  }
  async function closeStage() {
    if(fullscreenElement()===stage){
      try { await (document.exitFullscreen || document.webkitExitFullscreen).call(document); }
      catch { message("Use Escape or your browser's fullscreen control to exit."); return; }
    }
    nativeStage=false;expandStage(false);
  }
  fullButton.onclick=async()=>{
    if(stageExpanded){await closeStage();return;}
    expandStage(true);
    const request=stage.requestFullscreen || stage.webkitRequestFullscreen;
    if(request){try{await request.call(stage);nativeStage=fullscreenElement()===stage;}catch{/* Keep the accessible full-window fallback. */}}
  };
  const syncStage=()=>{
    if(fullscreenElement()===stage)nativeStage=true;
    else if(nativeStage){nativeStage=false;expandStage(false);}
  };
  document.addEventListener("fullscreenchange",syncStage);
  document.addEventListener("webkitfullscreenchange",syncStage);
  stage.addEventListener("keydown",event=>{
    if(!stageExpanded)return;
    if(event.key==="Escape"){event.preventDefault();closeStage();}
    if(event.key==="Tab"){
      const buttons=[...stage.querySelectorAll("button:not(:disabled), input:not(:disabled), select:not(:disabled), summary, a[href]")].filter(b=>b.getClientRects().length);
      const first=buttons[0],last=buttons[buttons.length-1];
      if(event.shiftKey && document.activeElement===first){event.preventDefault();last.focus();}
      else if(!event.shiftKey && document.activeElement===last){event.preventDefault();first.focus();}
    }
  });
  // Measure only changed text/width: normal status polling must not restart scrolling.
  const reducedMotion=matchMedia("(prefers-reduced-motion: reduce)");
  const scrollingLabels=["lyrionTitle","lyrionArtist"].map(id=>{
    const element=$(id), text=document.createElement("span");
    text.textContent=element.textContent;element.replaceChildren(text);element.classList.add("lyrionScrollingLabel");
    const label={element,text,animation:null,key:""};
    const pause=()=>label.animation?.pause();
    const resume=()=>{if(!element.matches(":hover, :focus-within"))label.animation?.play();};
    element.addEventListener("mouseenter",pause);element.addEventListener("mouseleave",resume);
    element.addEventListener("focusin",pause);element.addEventListener("focusout",resume);
    return label;
  });
  function measureLabels(){
    for(const label of scrollingLabels){
      const {element,text}=label, distance=Math.max(0,text.scrollWidth-element.clientWidth);
      const key=[text.textContent,element.clientWidth,distance,reducedMotion.matches].join("|");
      if(key===label.key)continue;label.key=key;label.animation?.cancel();label.animation=null;
      element.title=text.textContent;
      if(distance>1){element.tabIndex=0;}else{element.removeAttribute("tabindex");}
      if(distance<=1 || !element.clientWidth || reducedMotion.matches)continue;
      element.scrollLeft=0;
      const travel=distance/28, seconds=travel*2+4;
      label.animation=text.animate([
        {transform:"translateX(0)",offset:0},
        {transform:"translateX(0)",offset:2/seconds},
        {transform:"translateX(-"+distance+"px)",offset:(2+travel)/seconds},
        {transform:"translateX(-"+distance+"px)",offset:(4+travel)/seconds},
        {transform:"translateX(0)",offset:1}
      ],{duration:seconds*1000,iterations:Infinity,easing:"linear"});
      if(element.matches(":hover, :focus-within"))label.animation.pause();
    }
  }
  function setScrollingLabel(id,value){
    const label=scrollingLabels.find(item=>item.element.id===id);
    if(label.text.textContent!==value)label.text.textContent=value;
    measureLabels();
  }
  const labelResize=new ResizeObserver(measureLabels);
  scrollingLabels.forEach(label=>labelResize.observe(label.element));
  reducedMotion.addEventListener("change",measureLabels);
  document.fonts.ready.then(measureLabels);
  const api = async (route, body, query = "") => {
    const response = await fetch(`/api/lyrion/${route}${query}`, body ? { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({playerId:player,...body}) } : route==='status'?{signal:AbortSignal.timeout(15000),cache:'no-store'}:{});
    const result = await response.json(); if (!response.ok) throw new Error(result.error || "Lyrion request failed"); return result;
  };
  async function volumeRequest(body){try{await api("volume",body);await refreshStatus();}catch(error){message(error.message);}}
  const lyrionVolume=window.createVolumeControl($("lyrionVolume"),{set:value=>volumeRequest({value}),step:step=>volumeRequest({step})});
  let stationPreparation=null,actionGeneration=0;
  const run = fn => async event => {
    event?.preventDefault();
    if(busy){
      if(!stationPreparation||!event?.currentTarget?.dataset.lyrionControl)return;
      // Transport remains available while a finite station track downloads.
      // Cancel its pending start so a later response cannot resume playback.
      const pending=stationPreparation;stationPreparation=null;pending.controller.abort();
    }
    const generation=++actionGeneration;busy=true;ui.setAttribute('aria-busy','true');
    try{message('Working…');await fn(event);if(generation===actionGeneration)message('');}
    catch(error){if(generation===actionGeneration)message(error.message);}
    finally{if(generation===actionGeneration){busy=false;ui.removeAttribute('aria-busy');}}
  };
  async function stationRequest(url,body){
    const pending={controller:new AbortController()};stationPreparation=pending;message('Preparing station audio…');
    const deadline=setTimeout(()=>pending.controller.abort(),300000);
    try{
      const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,playerId:player}),signal:pending.controller.signal});
      const data=await response.json();if(!response.ok)throw Error(data.error||'SiriusXM request failed.');return data;
    }finally{clearTimeout(deadline);if(stationPreparation===pending)stationPreparation=null;}
  }
  const playerQuery = () => `?playerId=${encodeURIComponent(player)}`;
  const time = n => `${Math.floor(n/60)}:${String(Math.floor(n%60)).padStart(2,"0")}`;
  function button(label, fn) { const b=document.createElement("button"); b.type="button"; b.textContent=label; b.onclick=run(fn); return b; }
  let showResults=[],showResultsLabel="";
  async function showApi(action,body){if(action==='artist/play')return stationRequest('/api/siriusxm/ondemand/'+action,body);const r=await fetch("/api/siriusxm/ondemand/"+action,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...body,playerId:player})});const data=await r.json();if(!r.ok)throw Error(r.status===404&&action==="channel-shows"?"Channel show lists are ready for the next Rabbit Hole restart. You can use Find shows to search by channel name now.":data.error||"SiriusXM request failed.");return data;}
  function renderShows(items){
    const list=$("lyrionShowsResults");list.replaceChildren();
    for(const item of items){
      const row=document.createElement("li"),text=document.createElement("div"),sub=document.createElement("small"),actions=document.createElement("div");text.className="lyrionText";actions.className="lyrionActions";
      text.textContent=item.title;sub.textContent=[item.type.startsWith("show")?"Show":"Episode",item.duration?Math.round(item.duration/60)+" min":"",(item.description||"").replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim(),item.unentitled?"Not included in your subscription":item.unavailableReason].filter(Boolean).join(" · ");text.append(sub);row.append(text);
      if(item.type.startsWith("show"))actions.append(button("Episodes",async()=>{ $("lyrionShowsStatus").textContent="Loading episodes…";try{const data=await showApi("episodes",{id:item.id,type:item.type});renderShows(data.items);$("lyrionShowsBack").hidden=false;$("lyrionShowsStatus").textContent=item.title+" · "+data.items.length+" available episodes";}catch(e){$("lyrionShowsStatus").textContent=e.message;throw e;} }));
      if(item.playable)for(const [action,label]of [["play","Play Now"],["next","Play Next"],["add","Add to Queue"]]){const b=button(label,async()=>{if(!player)throw Error("Choose a Lyrion player first.");await showApi("queue",{id:item.id,type:item.type,action});$("lyrionShowsStatus").textContent=(action==="play"?"Starting ":"Queued ")+item.title;await refreshStatus();});b.setAttribute("aria-label",label+": "+item.title);actions.append(b);}
      row.append(actions);list.append(row);
    }
    if(!items.length){const empty=document.createElement("li");empty.textContent="No available episodes or shows found. Try another show name.";list.append(empty);}
  }
  $("lyrionShowsSearch").onsubmit=run(async()=>{ showResultsLabel=""; $("lyrionShowsStatus").textContent="Searching SiriusXM…";try{const data=await showApi("search",{query:$("lyrionShowsQuery").value});showResults=data.items.sort((a,b)=>Number(b.type.startsWith("show"))-Number(a.type.startsWith("show")));renderShows(showResults);$("lyrionShowsBack").hidden=true;$("lyrionShowsStatus").textContent=showResults.length+" shows and episodes";}catch(e){$("lyrionShowsStatus").textContent=e.message;throw e;} });
  $("lyrionShowsBack").onclick=()=>{renderShows(showResults);$("lyrionShowsBack").hidden=true;$("lyrionShowsStatus").textContent=showResultsLabel||showResults.length+" shows and episodes";};
  async function channelShows(favorite){
    selectTab("shows",true);
    const name=favorite.title.replace(/\s*\(\d+\)\s*$/,"");
    $("lyrionShowsQuery").value=name;$("lyrionShowsBack").hidden=true;$("lyrionShowsResults").replaceChildren();
    showResults=[];showResultsLabel="";$("lyrionShowsStatus").textContent="Loading shows from "+name+"…";
    try{
      const channel=favorite.title.match(/\((\d+)\)/)?.[1]||favorite.url.replace(/^sxm:/,"");
      const data=await showApi("channel-shows",{channel});showResults=data.items;
      showResultsLabel=data.channel+" · "+showResults.length+" shows";renderShows(showResults);
      $("lyrionShowsStatus").textContent=showResults.length?showResultsLabel:"No on-demand shows listed for "+data.channel+".";
    }catch(e){$("lyrionShowsStatus").textContent=e.message;throw e;}
  }
  function artworkImage(img, url, identity="", fallback="") {
    const key=JSON.stringify([url||"",identity,fallback]);
    if(img.dataset.artworkKey===key && !(img.dataset.retryAt && Date.now()>=Number(img.dataset.retryAt))){img.hidden=!url || !img.complete || !img.naturalWidth;return;}
    const retry=img.dataset.artworkKey===key;
    img.dataset.artwork=url || "";img.dataset.artworkIdentity=identity;img.dataset.artworkFallback=fallback;img.dataset.artworkKey=key;delete img.dataset.retryAt;img.hidden=true;
    const generation=String(Number(img.dataset.artworkGeneration||0)+1);img.dataset.artworkGeneration=generation;
    const current=()=>img.dataset.artworkGeneration===generation;
    let usingFallback=false;
    img.onload=()=>{if(!current())return;img.hidden=false;if(!usingFallback)delete img.dataset.retryAt;};
    img.onerror=()=>{if(!current())return;img.hidden=true;img.dataset.retryAt=String(Date.now()+30000);if(!usingFallback&&fallback&&fallback!==url){usingFallback=true;img.src=fallback;}};
    if(url){
      let source=url;const localProxy=url.startsWith('/api/lyrion/artwork?');
      // LMS can reuse a mutable cover URL for consecutive radio cuts. Give our
      // local proxy a track-specific browser cache key; leave exact CDN URLs alone.
      if(identity && localProxy){
        let hash=2166136261;for(let i=0;i<identity.length;i++)hash=Math.imul(hash^identity.charCodeAt(i),16777619);
        source+='&rh-art='+(hash>>>0).toString(36);
      }
      if(retry&&!localProxy)img.removeAttribute('src');
      img.src=retry&&localProxy?`${source}&retry=${Date.now()}`:source;
    }else img.removeAttribute("src");
  }
  let artistFavorites=[], artistFavoritesAt=0, currentArtistStation=null;
  async function refreshArtistFavorites(force=false){
    if(!force && Date.now()-artistFavoritesAt<30000)return;
    artistFavoritesAt=Date.now();
    try{artistFavorites=(await showApi("artist/favorites",{})).items;renderArtistStations(artistFavorites,true);syncArtistFavorites();$("lyrionArtistFavoritesStatus").textContent="";}catch(e){$("lyrionArtistFavoritesStatus").textContent="Could not load favorites. "+e.message;artistFavoritesAt=0;}
  }
  function syncArtistFavorites(){
    ui.querySelectorAll("[data-artist-favorite]").forEach(b=>{const saved=artistFavorites.some(s=>s.id===b.dataset.artistFavorite);b.textContent=saved?"Saved":"Favorite";b.disabled=saved;});
    $("lyrionArtistSaveCurrent").hidden=!currentArtistStation || artistFavorites.some(s=>s.id===currentArtistStation.id);
  }
  async function saveArtistFavorite(action,id){
    artistFavorites=(await showApi("artist/favorites",{action,id})).items;renderArtistStations(artistFavorites,true);syncArtistFavorites();
    $("lyrionArtistFavoritesStatus").textContent=action==="add"?"Station saved to favorites.":"Station removed from favorites.";
  }
  function renderArtistStations(items,savedList=false){
    const list=$(savedList?"lyrionArtistFavorites":"lyrionArtistResults");list.replaceChildren();
    for(const item of items){
      const row=document.createElement('li'),label=document.createElement('span'),actions=document.createElement('div');actions.className='lyrionActions';
      label.textContent=item.title;
      const detail=document.createElement('small');detail.className='lyrionChannelProgram';detail.textContent=item.playable?'With '+(item.similarArtists?.join(', ')||'related artists'):'Not included in your subscription';label.append(detail);
      if(item.artwork){const img=document.createElement('img');img.alt='';artworkImage(img,item.artwork);row.append(img);}row.append(label);
      const play=button('Play Station',async()=>{if(!player)throw Error('Choose a Lyrion player first.');await showApi('artist/play',{id:item.id});await refreshStatus();});play.disabled=!item.playable||!player;play.setAttribute('aria-label','Play Station '+item.title);actions.append(play);
      const favorite=button(savedList?'Remove':'Favorite',()=>saveArtistFavorite(savedList?'remove':'add',item.id));favorite.setAttribute('aria-label',(savedList?'Remove Favorite ':'Favorite ')+item.title);if(!savedList)favorite.dataset.artistFavorite=item.id;actions.append(favorite);
      row.append(actions);list.append(row);
    }
    if(!items.length){const empty=document.createElement('li');empty.textContent=savedList?'No favorite artist stations yet. Choose Favorite on a search result or the station you are playing.':'No artist stations found. Try another artist, or save a station in the SiriusXM app and choose My stations.';list.append(empty);}
  }
  async function findArtistStations(library=false){
    const query=$('lyrionArtistQuery').value.trim();if(!library&&!query)throw Error('Enter an artist name.');
    const version=epoch;$('lyrionArtistResults').replaceChildren();$('lyrionArtistStatus').textContent=library?'Loading your stations…':'Searching artist stations…';
    try{const data=await showApi(library?'artist/library':'artist/search',{query});if(version!==epoch)return;renderArtistStations(data.items);syncArtistFavorites();$('lyrionArtistStatus').textContent=data.items.length+' artist stations'+(library?' in your SiriusXM library':' found');}
    catch(e){$('lyrionArtistStatus').textContent=e.message;throw e;}
  }
  $('lyrionArtistSearch').onsubmit=run(()=>findArtistStations());
  $('lyrionArtistLibrary').onclick=run(()=>findArtistStations(true));
  $('lyrionArtistSaveCurrent').onclick=run(async()=>{if(currentArtistStation)await saveArtistFavorite('add',currentArtistStation.id);});
  $('lyrionArtistStop').onclick=run(async()=>{await showApi('artist/stop',{});await refreshStatus();});
  for(const name of ['Steve Aoki','Armin van Buuren','John Mayer','Bob Marley','Pearl Jam','The Beatles'])$('lyrionArtistShortcuts').append(button(name,async()=>{$('lyrionArtistQuery').value=name;await findArtistStations();}));
  let xtraFavorites=[],xtraFavoritesAt=0,currentXtraStation=null,xtraFavoritesRevision=0,xtraFavoritesRequest=0,xtraFavoriteSaving=false;
  async function xtraApi(action,body={}){
    if(action==='play')return stationRequest('/api/siriusxm/ondemand/xtra/play',body);
    const response=await fetch('/api/siriusxm/ondemand/xtra/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,playerId:player}),signal:AbortSignal.timeout(30000)});
    const data=await response.json();if(!response.ok)throw Error(data.error||'SiriusXM Xtra request failed.');return data;
  }
  async function refreshXtraFavorites(force=false){
    if(xtraFavoriteSaving||(!force&&Date.now()-xtraFavoritesAt<30000))return;
    xtraFavoritesAt=Date.now();const revision=xtraFavoritesRevision,request=++xtraFavoritesRequest;
    try{const items=(await xtraApi('favorites')).items;if(revision!==xtraFavoritesRevision||request!==xtraFavoritesRequest)return;xtraFavorites=items;renderXtraChannels(xtraFavorites,true);syncXtraFavorites();$('lyrionXtraFavoritesStatus').textContent='';}
    catch(e){if(revision!==xtraFavoritesRevision||request!==xtraFavoritesRequest)return;$('lyrionXtraFavoritesStatus').textContent='Could not load favorites. '+e.message;xtraFavoritesAt=0;}
  }
  function syncXtraFavorites(){
    ui.querySelectorAll('[data-xtra-favorite]').forEach(b=>{const saved=xtraFavorites.some(item=>item.id===b.dataset.xtraFavorite);b.textContent=saved?'Saved':'Favorite';b.disabled=saved;});
    $('lyrionXtraSaveCurrent').hidden=!currentXtraStation||xtraFavorites.some(item=>item.id===currentXtraStation.id);
  }
  async function saveXtraFavorite(action,id){
    xtraFavoritesRevision++;xtraFavoriteSaving=true;
    try{xtraFavorites=(await xtraApi('favorites',{action,id})).items;xtraFavoritesAt=Date.now();renderXtraChannels(xtraFavorites,true);syncXtraFavorites();
      $('lyrionXtraFavoritesStatus').textContent=action==='add'?'Xtra channel saved to favorites.':'Xtra channel removed from favorites.';
    }finally{xtraFavoriteSaving=false;}
  }
  function renderXtraChannels(items,savedList=false){
    const list=$(savedList?'lyrionXtraFavorites':'lyrionXtraResults');list.replaceChildren();
    for(const item of items){
      const row=document.createElement('li'),label=document.createElement('span'),actions=document.createElement('div');actions.className='lyrionActions';label.textContent=item.title;
      const detail=document.createElement('small');detail.className='lyrionChannelProgram';detail.textContent=item.playable===false?'Not included in your subscription':(item.description||'SiriusXM Xtra channel').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();label.append(detail);
      if(item.artwork){const img=document.createElement('img');img.alt='';artworkImage(img,item.artwork);row.append(img);}row.append(label);
      const play=button('Play Channel',async()=>{if(!player)throw Error('Choose a Lyrion player first.');await xtraApi('play',{id:item.id});await refreshStatus();});play.disabled=item.playable===false||!player;play.setAttribute('aria-label','Play Xtra channel '+item.title);actions.append(play);
      const favorite=button(savedList?'Remove':'Favorite',()=>saveXtraFavorite(savedList?'remove':'add',item.id));favorite.setAttribute('aria-label',(savedList?'Remove favorite Xtra channel ':'Favorite Xtra channel ')+item.title);if(!savedList)favorite.dataset.xtraFavorite=item.id;actions.append(favorite);
      row.append(actions);list.append(row);
    }
    if(!items.length){const empty=document.createElement('li');empty.className='muted';empty.textContent=savedList?'No favorite Xtra channels yet. Choose Favorite on a channel below.':'No Xtra channels found. Try another name or browse all Xtra channels.';list.append(empty);}
  }
  async function findXtraChannels(browseAll=false){
    const query=$('lyrionXtraQuery').value.trim();if(!browseAll&&!query)throw Error('Enter a channel name or mood.');
    const version=epoch,list=$('lyrionXtraResults');list.replaceChildren();list.setAttribute('aria-busy','true');$('lyrionXtraStatus').textContent=browseAll?'Loading Xtra channels…':'Searching Xtra channels…';
    try{const data=await xtraApi(browseAll?'browse':'search',{query});if(version!==epoch)return;renderXtraChannels(data.items);syncXtraFavorites();$('lyrionXtraStatus').textContent=data.items.length+' Xtra channels'+(browseAll?' available':' found');}
    catch(e){$('lyrionXtraStatus').textContent=e.message;throw e;}
    finally{list.removeAttribute('aria-busy');}
  }
  $('lyrionXtraSearch').onsubmit=run(()=>findXtraChannels());
  $('lyrionXtraBrowse').onclick=run(()=>findXtraChannels(true));
  $('lyrionXtraSaveCurrent').onclick=run(async()=>{if(currentXtraStation)await saveXtraFavorite('add',currentXtraStation.id);});
  $('lyrionXtraStop').onclick=run(async()=>{await xtraApi('stop');await refreshStatus();});
  for(const name of ['Zen','Chill','Affirmations'])$('lyrionXtraShortcuts').append(button(name,async()=>{$('lyrionXtraQuery').value=name;await findXtraChannels();}));
  function renderFavorites() {
    $("lyrionFavorites").replaceChildren();
    $("lyrionStageChannels").replaceChildren();
    for (const favorite of favorites) {
      const channel=button(favorite.title,async()=>{await api("favorites/play",{id:favorite.id});await refreshStatus();});
      const channelLabel=document.createElement("span");channelLabel.textContent=favorite.title;channel.replaceChildren(channelLabel);
      if(favorite.artwork){const icon=document.createElement("img");icon.alt="";artworkImage(icon,favorite.artwork);channel.prepend(icon);}
      const summary=programSummary(channelMetadata.get(favorite.id));if(summary){const details=document.createElement("small");details.className="lyrionChannelProgram";details.textContent=summary;channel.append(details);}
      channel.disabled=!player;channel.setAttribute("aria-label",`Play favorite channel ${favorite.title}`);
      $("lyrionStageChannels").append(channel);
      const row=document.createElement("li");
      if(favorite.artwork){ const img=document.createElement("img");img.alt="";artworkImage(img,favorite.artwork);row.append(img); }
      const text=document.createElement("span");text.textContent=favorite.title;const summaryText=programSummary(channelMetadata.get(favorite.id));if(summaryText){const details=document.createElement("small");details.className="lyrionChannelProgram";details.textContent=summaryText;text.append(details);}row.append(text);
      const actions=document.createElement("div");actions.className="lyrionActions";
      const play=button("Play Channel",async()=>{await api("favorites/play",{id:favorite.id});await refreshStatus();});
      play.disabled=!player;play.setAttribute("aria-label",`Play ${favorite.title}`);
      const remove=button("Remove",async()=>{ favorites=(await api("favorites",{action:"remove",id:favorite.id})).favorites;renderFavorites(); });
      remove.setAttribute("aria-label",`Remove ${favorite.title} from favorites`);
      const shows=button("Shows",()=>channelShows(favorite));shows.setAttribute("aria-label","Shows from "+favorite.title);
      actions.append(play,shows,remove);row.append(actions);$("lyrionFavorites").append(row);
    }
    if(!favorites.length){ const empty=document.createElement("li");empty.className="muted";empty.textContent="No favorite channels yet. Browse SiriusXM and choose Favorite beside a channel.";$("lyrionFavorites").append(empty); }
    if(!favorites.length){const empty=document.createElement("p");empty.className="muted";empty.textContent="No saved channels yet. Choose Favorite beside a SiriusXM channel in Sources & Discovery.";$("lyrionStageChannels").append(empty);}
    ui.querySelectorAll("[data-favorite-id]").forEach(b=>{const saved=favorites.some(f=>f.id===b.dataset.favoriteId);b.textContent=saved?"Saved":"Favorite";b.disabled=saved;});
  }
  let resultsFolded=false;
  const foldResults=folded=>{resultsFolded=folded;setPanelFolded("#lyrionResultsToggle","#lyrionResultsBody",folded,"the source list");};
  function artCell(url){
    const cell=document.createElement("span");cell.className="queueArt"+(url?"":" queueArtEmpty");cell.setAttribute("aria-hidden","true");
    if(url){const img=document.createElement("img");img.alt="";artworkImage(img,url);cell.append(img);}
    return cell;
  }
  function queueRow(t,playing){
    const row=document.createElement("li"),b=document.createElement("button"),pos=document.createElement("span"),text=document.createElement("span"),title=document.createElement("strong"),sub=document.createElement("small");
    b.type="button";b.className="queueItemButton";b.title="Play from Here";b.dataset.queueIndex=String(t.index);if(playing)b.setAttribute("aria-current","true");
    pos.className="queueItemPosition";pos.setAttribute("aria-hidden","true");pos.textContent=String(t.index+1).padStart(2,"0");
    const art=artCell(t.artwork);
    text.className="queueText";title.className="queueItemTitle";title.textContent=t.title;sub.textContent=[playing?"Playing":"",[t.artist,t.album].filter(Boolean).join(" - ")].filter(Boolean).join(" · ");text.append(title,sub);
    b.append(pos,art,text);b.onclick=run(async()=>{await api("control",{action:"jump",index:t.index});await refreshStatus();});row.append(b);return row;
  }
  function renderItems(items, append=false) {
    if (!append) { $("lyrionResults").replaceChildren(); foldResults(false); }
    for (const item of items) {
      const row=document.createElement("li"); row.className="queueItemStatic lyrionResultRow";
      const art=artCell(item.artwork);
      const text=document.createElement("span"), title=document.createElement("strong"), sub=document.createElement("small"); text.className="queueText"; title.className="queueItemTitle"; title.textContent=item.title;
      sub.textContent=[item.artist,item.source].filter(Boolean).join(" · "); text.append(title,sub); row.append(art,text);
      const actions=document.createElement("div"); actions.className="lyrionActions playlistBrowserActions";
      if(item.actions?.favorite){
        const save=button("Favorite",async()=>{favorites=(await api("favorites",{action:"add",token:item.actions.favorite})).favorites;renderFavorites();});
        save.dataset.favoriteId=item.favoriteId;save.setAttribute("aria-label",`Favorite ${item.title}`);
        if(favorites.some(f=>f.id===item.favoriteId)){save.textContent="Saved";save.disabled=true;}
        actions.append(save);
      }
      if (item.actions?.browse) actions.append(button(item.input ? "Search" : "Browse", async()=>{
        history.push({...browseRequest}); await browse({token:item.actions.browse, query:$("lyrionQuery").value});
      }));
      for (const [action,label] of [["play","Play"],["next","Play Next"],["add","Add"]]) if(item.actions?.[action]) actions.append(button(label,async()=>{
        await api("queue",{action,token:item.actions[action]}); await refreshStatus();
      }));
      row.append(actions); $("lyrionResults").append(row);
    }
    if (!$("lyrionResults").children.length) { const row=document.createElement("li"); row.textContent="No items returned. Try another search or source."; $("lyrionResults").append(row); }
  }
  async function browse(request, append=false) {
    const version=epoch; const result=await api("browse",request); if(version!==epoch)return;
    browseRequest=request; renderItems(result.items,append); $("lyrionMore").hidden=(request.offset||0)+result.items.length>=result.count;
    $("lyrionBack").disabled=!history.length; $("lyrionBrowseTitle").textContent=result.message || `${Number(result.count).toLocaleString()} ${Number(result.count)===1?"Item":"Items"}`;
  }
  async function home() { history=[]; const source=sources.find(s=>s.id===$("lyrionSource").value); await browse(source?.actions?.browse?{token:source.actions.browse,query:$("lyrionQuery").value}:{source:source?.id||"local"}); }
  async function search(all) {
    const version=epoch; const result=await api("search",{query:$("lyrionQuery").value,sources:all?[]:[$("lyrionSource").value]}); if(version!==epoch)return;
    renderItems(result.results.flatMap(r=>r.items)); $("lyrionMore").hidden=true;
    history=[]; $("lyrionBack").disabled=true;
    if(result.results.length===1&&result.results[0].request){browseRequest=result.results[0].request;$("lyrionMore").hidden=result.results[0].items.length>=result.results[0].count;}
    $("lyrionBrowseTitle").textContent=result.results.map(r=>`${r.source}: ${r.error||(r.searchable===false?"browse only":`${r.items.length} of ${r.count} results`)}`).join(" · ");
  }
  let seekHeld=false;
  function renderLyrionSeek(s){
    const bar=$("lyrionProgress"),duration=Number(s?.duration)||0,position=Math.min(Number(s?.position)||0,duration||Infinity);
    bar.max=String(duration||1);bar.disabled=!s?.canSeek;
    if(seekHeld)return;
    bar.value=String(duration?Math.floor(position):0);bar.style.setProperty("--seek-progress",`${duration?Math.min(100,position/duration*100):0}%`);
    $("lyrionTime").textContent=duration?`${time(position)} / ${time(duration)}`:s?.state==="playing"?"Live stream":"";
  }
  $("lyrionProgress").addEventListener("pointerdown",()=>{seekHeld=true;});
  $("lyrionProgress").addEventListener("input",()=>{seekHeld=true;const bar=$("lyrionProgress");bar.style.setProperty("--seek-progress",`${Number(bar.max)?Math.min(100,Number(bar.value)/Number(bar.max)*100):0}%`);$("lyrionTime").textContent=`${time(Number($("lyrionProgress").value))} / ${time(Number($("lyrionProgress").max))}`;});
  $("lyrionProgress").addEventListener("change",async()=>{
    try{await api("seek",{seconds:Number($("lyrionProgress").value)});}catch(error){message(error.message);}finally{seekHeld=false;}
    try{await refreshStatus();}catch(error){message(error.message);}
  });
  $("lyrionProgress").addEventListener("blur",()=>{seekHeld=false;});
  function plateDarkGlyph(img){
    try{
      const canvas=document.createElement("canvas");canvas.width=canvas.height=32;const g=canvas.getContext("2d");g.drawImage(img,0,0,32,32);
      const data=g.getImageData(0,0,32,32).data;let covered=0,light=0;
      for(let i=0;i<data.length;i+=4){if(data[i+3]<128)continue;covered++;light+=(0.2126*data[i]+0.7152*data[i+1]+0.0722*data[i+2])/255;}
      const dark=covered>0&&covered<0.6*1024&&light/covered<0.2;
      img.classList.toggle("lyrionIconPlate",dark);img.style.background=dark?"#ececec":"";
    }catch{}
  }
  function homeCard(item,open){
    const [title,...rest]=String(item.title).split("\n"),artist=rest.join(" · ");
    const b=document.createElement("button");b.type="button";b.className="lyrionCard";
    const art=document.createElement("span");art.className="lyrionCardArt";const img=document.createElement("img");img.alt="";artworkImage(img,item.artwork||"");art.append(img);
    const name=document.createElement("strong");name.textContent=title;b.append(art,name);
    if(artist){const sub=document.createElement("small");sub.textContent=artist;b.append(sub);}
    b.setAttribute("aria-label",(item.actions?.play?"Play ":"Open ")+title+(artist?" by "+artist:""));b.onclick=run(open);
    const row=document.createElement("li");row.append(b);return row;
  }
  function shelfStatus(id,text){const status=$(id);status.textContent=text;status.hidden=!text;}
  async function openSource(id){$("lyrionSource").value=id;renderSourceChoices();selectTab("sources",true);await home();}
  function renderHome(data){
    const opener=item=>item.actions?.play?async()=>{await api("queue",{action:"play",token:item.actions.play});await refreshStatus();}
      :item.actions?.browse?async()=>{selectTab("sources",true);history=[];await browse({token:item.actions.browse});}:null;
    for(const [list,shelf,failure,empty] of [["lyrionNewMusic",data.newMusic,"Could not load new music. ","No albums in the Lyrion library yet."],
      ["lyrionRadios",data.favorites,"Could not load favorites. ","No favorites in Lyrion yet. Favorite a station or album in Lyrion and it appears here."]]){
      $(list).replaceChildren(...(shelf?.items||[]).map(item=>[item,opener(item)]).filter(([,open])=>open).map(([item,open])=>homeCard(item,open)));
      shelfStatus(list+"Status",shelf?.error?failure+shelf.error:$(list).children.length?"":empty);
    }
    const explore=data.explore?.sources||[];
    $("lyrionExplore").replaceChildren(...explore.map(source=>{
      const b=document.createElement("button");b.type="button";b.className="lyrionExploreTile";
      const icon=document.createElement("img");icon.alt="";icon.addEventListener("load",()=>{if(source.artworkFallback&&icon.src.endsWith(source.artworkFallback))delete icon.dataset.retryAt;plateDarkGlyph(icon);});artworkImage(icon,source.artwork||source.artworkFallback||"","",source.artworkFallback||"");
      const label=document.createElement("span");label.textContent=source.title;b.append(icon,label);b.onclick=run(()=>openSource(source.id));
      const row=document.createElement("li");row.append(b);return row;
    }));
    shelfStatus("lyrionExploreStatus",data.explore?.error?"Could not load sources. "+data.explore.error:explore.length?"":"No sources reported by this player.");
  }
  async function loadHome(){
    const version=epoch,requestedPlayer=player;
    try{const data=await api("home",null,playerQuery());if(version===epoch&&requestedPlayer===player)renderHome(data);}
    catch(error){if(version===epoch&&requestedPlayer===player)renderHome({newMusic:{error:error.message},favorites:{error:error.message},explore:{error:error.message}});}
  }
  let enrichedDetails=null,shownTrack=null,shownDuration=0,shownStatus=null;
  const detailKey=t=>JSON.stringify([t?.title||"",t?.artist||""]);
  function lyrionDetailRows(track,duration,status=null,enriched=null){
    if(!track)return [];
    const station=status?.siriusxmMetadata?null:status?.station;
    const d=track.details||{},e=enriched||{},rows=[];
    const codecs={flc:"FLAC",alc:"ALAC",mp3:"MP3",aac:"AAC",mp4:"AAC",wav:"WAV",aif:"AIFF",dsf:"DSF",dff:"DFF",ogg:"Ogg Vorbis",ops:"Opus",wma:"WMA",wvp:"WavPack",ape:"Monkey's Audio"};
    if(station?.name)rows.push(["Station",station.name]);
    if(duration>0)rows.push(["Track Length",time(duration)]);else if(track.source!=="Local")rows.push(["Track Length",Number(status?.position)>0?`Live stream · ${time(Number(status.position))}`:"Live stream"]);
    if(station?.description)rows.push(["About",station.description]);
    const released=e.releaseDate||(d.year?String(d.year):"")||(e.releaseYear?String(e.releaseYear):"");
    if(released)rows.push(["Released",released]);
    if(e.label)rows.push(["Label",e.label]);
    const genre=d.genre||e.genre;if(genre)rows.push(["Genre",genre]);
    const rate=[d.sampleRate?`${+(d.sampleRate/1000).toFixed(1)} kHz`:"",d.bitDepth?`${d.bitDepth}-bit`:""].filter(Boolean).join(" / ");
    const format=[d.format?codecs[d.format.toLowerCase()]||d.format:"",rate,(d.bitrate||"").replace(/(\d)kbps/i,"$1 kbps")].filter(Boolean).join(" · ");
    if(format)rows.push(track.source==="Local"?["Format",format,"Library file"]:["Format",format]);
    const bpmKey=[Number(e.bpm)>0?`${Math.round(Number(e.bpm))} BPM`:"",e.keyName||"",e.camelot&&e.camelot!==e.keyName?e.camelot:""].filter(Boolean).join(" • ");
    if(bpmKey)rows.push(["BPM / Key",bpmKey]);
    if(d.albumArtist&&d.albumArtist.toLowerCase()!==String(track.artist||"").toLowerCase())rows.push(["Album Artist",d.albumArtist]);
    if(d.composer)rows.push(["Composer",d.composer]);
    if(d.conductor)rows.push(["Conductor",d.conductor]);
    if(d.trackNumber)rows.push(["Track",String(d.trackNumber)+(d.albumTrackCount>=d.trackNumber?` of ${d.albumTrackCount}`:"")+(d.disc&&d.discCount>1?` · Disc ${d.disc} of ${d.discCount}`:"")]);
    if(d.compilation)rows.push(["Compilation","Yes"]);
    if(d.replayGain!==null&&d.replayGain!==undefined)rows.push(["ReplayGain",`${d.replayGain>0?"+":""}${d.replayGain.toFixed(1)} dB`]);
    if(d.fileSize>0)rows.push(["File Size",d.fileSize>=1e9?`${(d.fileSize/1e9).toFixed(2)} GB`:`${(d.fileSize/1e6).toFixed(1)} MB`]);
    if(d.added>0)rows.push(["Added",new Date(d.added*1000).toLocaleDateString("en-US",{year:"numeric",month:"short",day:"numeric"})]);
    return rows;
  }
  function renderLyrionDetails(track,duration,status=null){
    shownTrack=track;shownDuration=duration;shownStatus=status;
    const list=$("lyrionDetails"),rows=lyrionDetailRows(track,duration,status,enrichedDetails?.key===detailKey(track)?enrichedDetails.details:null);
    list.replaceChildren(...rows.map(([label,value,note])=>{const row=document.createElement("div"),dt=document.createElement("dt"),dd=document.createElement("dd");row.className="sourceRow";dt.className="sourceLabel";dd.className="sourceValue";dt.textContent=label;if(label==="Format")dd.innerHTML=formatBadge.html(value);else dd.textContent=value;if(note){const n=document.createElement("span");n.className="sourceNote";n.textContent=note;dd.append(" ",n);}row.append(dt,dd);return row;}));
    list.hidden=!rows.length;
    const format=rows.find(([label])=>label==="Format");
    $("lyrionNow").dispatchEvent(new CustomEvent("lyrion-format", { detail: { text: format?.[1] || "", note: format?.[2] || "" } }));
  }
  function renderLyrionSystem(snapshot){
    const cpu=snapshot?.cpu?.temperatureC,gpu=snapshot?.gpu?.temperatureC;
    $("lyrionTemps").hidden=!pcMonitorShowsTemps(snapshot);
    $("lyrionSystem").hidden=$("lyrionTemps").hidden&&$("lyrionConnections").hidden;
    $("lyrionTempCpu").textContent=pcMonitorTempText(cpu);$("lyrionTempGpu").textContent=pcMonitorTempText(gpu);
    setPcTempChipState($("lyrionTempCpuChip"),cpu);setPcTempChipState($("lyrionTempGpuChip"),gpu);
  }
  let systemLoading=false;
  async function refreshLyrionSystem(){
    if(ui.hidden||activeTab!=="now"||document.hidden||systemLoading)return;systemLoading=true;
    try{const response=await fetch("/api/pc-monitor",{cache:"no-store"});renderLyrionSystem(response.ok?await response.json():null);}
    catch{renderLyrionSystem(null);}finally{systemLoading=false;}
  }
  function renderHqplayer(h,status=null){
    const line=$("lyrionHqplayer"),text=hqplayerSummary(h);
    line.textContent=text;line.hidden=!text;renderHqpHost(line,h);
    $("lyrionNow").dispatchEvent(new CustomEvent("lyrion-signal", { detail: { zoneName: status?.playerName || "", state: status?.connected ? status.state : "", hqplayer: h || null } }));
  }
  let statusRequest=0,lastAppliedStatus=0;
  function upNext(s){
    const next=(s.queue||[]).find(q=>q.index===s.queueIndex+1),remaining=Math.max(0,(Number(s.queueCount)||0)-(Number(s.queueIndex)||0)-1);
    if(next)return `Up Next: ${[next.title,next.artist].filter(Boolean).join(" - ")} · ${remaining} remaining`;
    return remaining?`${remaining} remaining`:"Nothing queued after this";
  }
  function playerLines(s){
    const p=s?.player;if(!p)return [];
    return [
      [s.connected?(p.server?`Connected to Lyrion ${p.server}`:"Connected to Lyrion"):"Lyrion player offline",s.connected?"":"statusOffline"],
      [[p.model,p.firmware].filter(Boolean).join(" · "),""],[p.ip?`IP ${p.ip}`:"",""],
      [s.connected&&!p.power?"Power off":"","statusUnknown"],
      [p.repeat||p.shuffle?`Repeat ${p.repeat||"off"} · Shuffle ${p.shuffle||"off"}`:"",""],
      [p.syncedWith?.length?`Synced with ${p.syncedWith.join(", ")}`:"",""]
    ].filter(([text])=>text);
  }
  function renderLyrionPlayerInfo(s){
    const lines=playerLines(s),box=$("lyrionConnections"),stack=document.createElement("div");stack.className="statusStack";
    stack.replaceChildren?.(...lines.map(([text,state])=>{const line=document.createElement("p");line.className="statusPill"+(state?" "+state:"");line.textContent=text;return line;}));
    box.replaceChildren(stack);box.hidden=!lines.length;$("lyrionSystem").hidden=$("lyrionTemps").hidden&&box.hidden;
  }
  async function refreshStatus() {
    if(!player)return; const version=epoch,requestedPlayer=player;
    const request=++statusRequest;
    const s=await api("status",null,`?playerId=${encodeURIComponent(requestedPlayer)}&offset=${queueOffset}`); if(version!==epoch||requestedPlayer!==player||request<lastAppliedStatus)return;lastAppliedStatus=request;
    ui.querySelectorAll("[data-lyrion-control]").forEach(b=>{b.disabled=!s.connected;});
    const station=s.artistStation?.type==='channel-xtra'?null:s.artistStation;currentArtistStation=station;syncArtistFavorites();void refreshArtistFavorites();
    $("lyrionArtistSession").textContent=station?station.title+" · "+(station.reason||(station.active?"Automatically adding songs":"Automatic additions stopped")):"";
    $("lyrionArtistStop").hidden=!station?.active;
    const xtraStation=s.xtraStation||(s.artistStation?.type==='channel-xtra'?s.artistStation:null);currentXtraStation=xtraStation;syncXtraFavorites();void refreshXtraFavorites();
    $('lyrionXtraSession').textContent=xtraStation?xtraStation.title+' · '+(xtraStation.reason||(xtraStation.active?'Automatically adding songs':'Automatic additions stopped')):'';
    $('lyrionXtraStop').hidden=!xtraStation?.active;
    const t=(s.displayPlaybackState||s).nowPlaying;
    stage.dispatchEvent(new CustomEvent('lyrion-track',{detail:t}));
    stage.dispatchEvent(new CustomEvent('lyrion-playback',{detail:{playerId:player,trackUrl:s.nowPlaying?.url||'',position:s.position,duration:s.duration,state:s.state}}));
    const metadata=s.siriusxmMetadata,program=$("lyrionSxm");const aboutOpen=program.querySelector("details")?.open;program.replaceChildren();program.hidden=!metadata;
    if(metadata){
      const channel=document.createElement("h3");channel.textContent=metadata.channelName+(metadata.channelNumber?" · CH "+metadata.channelNumber:"");program.append(channel);
      for(const [label,value] of [["Current show",metadata.currentShow],["Show",metadata.showStart&&metadata.showEnd?showTime(metadata.showStart)+" – "+showTime(metadata.showEnd):null],["Next",metadata.nextShow?metadata.nextShow+" · "+showTime(metadata.nextShowStart):null]]){if(!value)continue;const line=document.createElement("p");const strong=document.createElement("strong");strong.textContent=label+": ";line.append(strong,document.createTextNode(value));program.append(line);}
      if(metadata.currentShowDescription){const details=document.createElement("details"),summary=document.createElement("summary"),description=document.createElement("p");details.open=!!aboutOpen;summary.textContent="About This Show";description.textContent=metadata.currentShowDescription;details.append(summary,description);program.append(details);}
    }
    void refreshFavoriteMetadata();
    setScrollingLabel("lyrionTitle",t?.title||"Nothing playing"); setScrollingLabel("lyrionArtist",[t?.artist,t?.album].filter(Boolean).join(" - "));
    renderLyrionDetails(t,s.duration,s);
    renderLyrionPlayerInfo(s);
    lyrionVolume.update(s.connected?s.volume:null);
    $("lyrionCompactTitle").textContent=[t?.title,t?.artist].filter(Boolean).join(" - ");
    renderHqplayer(s.hqplayer, s);
    $("lyrionChain").textContent=`Lyrion → ${s.playerName} · ${s.connected?s.state:"player offline"}${t?.source?` · ${t.source}`:""}`;
    const artworkIdentity=JSON.stringify([requestedPlayer,t?.url||'',t?.title||'',t?.artist||'']);
    artworkImage($("lyrionCover"),t?.artwork || "",artworkIdentity,t?.artworkFallback||"");
    artworkImage($("lyrionBackdrop"),t?.artwork || "",artworkIdentity,t?.artworkFallback||"");
    $("lyrionStageQueue").textContent=upNext(s);
    ui.querySelectorAll("img[data-retry-at]").forEach(img=>artworkImage(img,img.dataset.artwork,img.dataset.artworkIdentity||'',img.dataset.artworkFallback||''));
    renderLyrionSeek(s);
    $("lyrionQueueCount").textContent=`${s.queueCount} ${s.queueCount===1?"Item":"Items"}${s.queueCount?` · Showing ${queueOffset+1}-${queueOffset+s.queue.length}`:""}`;
    $("lyrionQueue").replaceChildren(...s.queue.map(t=>queueRow(t,t.index===s.queueIndex)));
    stage.dispatchEvent(new CustomEvent('lyrion-queue',{detail:{items:s.queue,index:s.queueIndex,count:s.queueCount}}));
    $("lyrionQueueMore").hidden=s.queueCount<=50;
    $("lyrionQueueMore").textContent=queueOffset+50>=s.queueCount?"Back to Queue Start":"Next Queue Page";
    $("lyrionQueueMore").onclick=run(async()=>{queueOffset=queueOffset+50>=s.queueCount?0:queueOffset+50;await refreshStatus();});
  }
  async function loadPlayer() {
    const version=++epoch,requestedPlayer=player;
    stage.dispatchEvent(new CustomEvent('lyrion-track',{detail:null}));
    // Invalidate the previous player before any asynchronous favorites/source
    // reads, so a late old-player response cannot restore its title or artwork.
    artworkImage($("lyrionCover"), "");artworkImage($("lyrionBackdrop"), "");
    renderFavorites();
    currentArtistStation=null;syncArtistFavorites();await refreshArtistFavorites(true);
    $("lyrionArtistSession").textContent="";$("lyrionArtistStop").hidden=true;
    currentXtraStation=null;syncXtraFavorites();await refreshXtraFavorites(true);
    $('lyrionXtraSession').textContent='';$('lyrionXtraStop').hidden=true;$('lyrionXtraResults').replaceChildren();$('lyrionXtraStatus').textContent='Search for an Xtra channel or browse the catalog.';
    if(version!==epoch||requestedPlayer!==player)return;
    $("lyrionArtistResults").replaceChildren();$("lyrionArtistStatus").textContent="Search an artist or choose a shortcut."; queueOffset=0; history=[]; $("lyrionResults").replaceChildren(); $("lyrionQueue").replaceChildren();
    ui.querySelectorAll("[data-lyrion-control]").forEach(b=>{b.disabled=!player;});
    if(!player){ for(const id of ["lyrionNewMusic","lyrionRadios","lyrionExplore"])$(id).replaceChildren(); shelfStatus("lyrionNewMusicStatus","Choose a Lyrion player above to see its music."); shelfStatus("lyrionRadiosStatus",""); shelfStatus("lyrionExploreStatus",""); $("lyrionSxm").hidden=true; setScrollingLabel("lyrionTitle","Choose Your Lyrion Player"); setScrollingLabel("lyrionArtist",""); renderLyrionDetails(null,0); lyrionVolume.update(null); artworkImage($("lyrionCover"), ""); artworkImage($("lyrionBackdrop"), ""); $("lyrionStageQueue").textContent=""; $("lyrionChain").textContent="Lyrion"; renderHqplayer(null); renderLyrionSeek(null); $("lyrionQueueCount").textContent=""; return; }
    const availableSources=await api("sources",null,playerQuery());if(version!==epoch||requestedPlayer!==player)return;sources=availableSources.sources;syncSiriusXm();
    $("lyrionSource").replaceChildren(...sources.map(s=>new Option(s.title,s.id)));
    void loadHome(); void refreshLyrionSystem(); await refreshStatus(); await home();
  }
  async function refreshPlayers() {
    const result=await api("players"),preferred=player||result.selectedPlayer||""; player=result.players.some(p=>p.id===preferred)?preferred:"";
    $("lyrionPlayer").replaceChildren(new Option("Choose a Player",""),...result.players.map(p=>new Option(`${p.name}${p.connected?"":" (offline)"}`,p.id)));
    $("lyrionPlayer").value=player;renderPlayerChoices(); favorites=(await api("favorites")).favorites;renderFavorites(); await loadPlayer();
    if(!result.players.length)message("No Lyrion players found. Connect a player in Lyrion, then refresh.");
    else if(preferred&&!player)message("Your previous Lyrion player is unavailable. Choose a player above to start playback.");
  }
  $("lyrionPlayer").onchange=run(async()=>{player=$("lyrionPlayer").value; if(player)await api("player",{});await loadPlayer();});
  $("lyrionRefresh").onclick=run(refreshPlayers); $("lyrionSource").onchange=run(home); $("lyrionHome").onclick=run(home); $("lyrionNewMusicMore").onclick=run(()=>openSource("local-new"));
  $("lyrionFindChannels").onclick=run(async()=>{
    const source=sources.find(s=>s.id==="siriusxm");if(!source)throw new Error("Choose a connected player with the SiriusXM plugin enabled in Lyrion.");
    $("lyrionSource").value=source.id;renderSourceChoices();selectTab("sources",true);await home();
  });
  $("lyrionSearch").onsubmit=run(()=>search(false)); $("lyrionSearchAll").onclick=run(()=>search(true));
  $("lyrionBack").onclick=run(()=>browse(history.pop()||{source:"local"}));
  $("lyrionResultsToggle").onclick=()=>foldResults(!resultsFolded);
  $("lyrionMore").onclick=run(()=>browse({...browseRequest,offset:(browseRequest.offset||0)+50},true));
  ui.querySelectorAll("[data-lyrion-control]").forEach(b=>b.onclick=run(async()=>{if(b.dataset.lyrionControl==="clear"&&!confirm("Clear this Lyrion player's queue?"))return;await api("control",{action:b.dataset.lyrionControl});await refreshStatus();}));
  async function selectSystem() {
    const selected=$("playbackSystem").value; document.body.dataset.playbackSystem=selected; ui.hidden=selected!=="lyrion";
    try { localStorage.setItem("rabbitHole.playbackSystem",selected); } catch {}
    if(selected==="lyrion") { try {await refreshPlayers();}catch(e){message(`Cannot connect to Lyrion. ${e.message}. Check LYRION_URL and refresh players.`);} }
  }
  $("playbackSystem").onchange=selectSystem;
  try { $("playbackSystem").value=localStorage.getItem("rabbitHole.playbackSystem")==="lyrion"?"lyrion":"roon"; } catch {}
  renderSystemChoices();
  selectSystem();
  void loadHqplayerLinks();
  void loadPlaybackLinks();
  async function pollStatus(){if(!ui.hidden&&!polling&&!document.hidden){polling=true;try{await refreshStatus();}catch(e){message(e.message);}finally{polling=false;}}}
  setInterval(pollStatus,3000);
  setInterval(refreshLyrionSystem,10000);
  document.addEventListener('visibilitychange',pollStatus);
  document.addEventListener('fullscreenchange',pollStatus);
  window.addEventListener('pageshow',pollStatus);
  window.addEventListener('online',pollStatus);
})();
