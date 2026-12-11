/* Track Analyzer — in-app search (v3.50.0)
 *
 * One bar, two kinds of search:
 *  (a) Instant in-app search. The index is built from the live page and
 *      the data modules — workout cards, lift cards, the coaching
 *      guide (TrackKB), the Knowledge Library (TrackLibrary) and the
 *      Guide cues (TrackClassic.content). A result jumps straight to
 *      the matching card: the right tab opens, the right level is
 *      picked, the right Workouts/Lifts sub-tab is picked, and the
 *      card scrolls into view and flashes. Nothing here leaves the phone.
 *  (b) "Search the web". A static PWA cannot run a live web search
 *      itself, so this opens the query in the device browser (Google
 *      or YouTube search) and says so in the UI — it never pretends
 *      the app searched the web internally.
 * Ranking is plain token matching: every word must match somewhere,
 * title matches count most. Empty query shows nothing; no matches
 * says so and points at the web buttons. */
(function(){
'use strict';
function norm(s){ return String(s==null?'':s).toLowerCase(); }
function tokens(q){ return norm(q).split(/[^a-z0-9]+/).filter(function(t){ return t.length > 1; }); }
function $(id){ return document.getElementById(id); }

/* ---------- pure ranking (testable without a DOM) ---------- */
/* entry: { kind, title, sub, haystack, view, targetId, level, group, el } */
function searchIndex(entries, q){
  var ts = tokens(q);
  if(!ts.length || !entries || !entries.length) return [];
  var phrase = norm(q).trim();
  var out = [];
  for(var i=0;i<entries.length;i++){
    var e = entries[i], score = 0, all = true;
    var title = norm(e.title), sub = norm(e.sub||''), hay = norm(e.haystack||'');
    for(var j=0;j<ts.length;j++){
      var t = ts[j], hit = false;
      if(title.indexOf(t) !== -1){ score += 3; hit = true; }
      if(sub.indexOf(t) !== -1){ score += 1; hit = true; }
      if(hay.indexOf(t) !== -1){ score += 1; hit = true; }
      if(!hit){ all = false; break; }
    }
    if(!all) continue;
    if(phrase.length > 2 && title.indexOf(phrase) !== -1) score += 5;
    else if(phrase.length > 2 && hay.indexOf(phrase) !== -1) score += 2;
    out.push({ entry:e, score:score });
  }
  out.sort(function(a,b){ return b.score - a.score; });
  return out.slice(0, 12).map(function(s){ return s.entry; });
}

/* ---------- web search (honest: opens the device browser) ---------- */
function googleUrl(q){ return 'https://www.google.com/search?q=' + encodeURIComponent(String(q||'').trim()); }
function youtubeUrl(q){ return 'https://www.youtube.com/results?search_query=' + encodeURIComponent(String(q||'').trim()); }
function openWeb(kind, q){
  q = String(q||'').trim();
  if(!q) return false;
  try{ window.open(kind === 'video' ? youtubeUrl(q) : googleUrl(q), '_blank', 'noopener,noreferrer'); return true; }
  catch(e){ return false; }
}

/* ---------- index from the live page ---------- */
var VIEW_NAME = { sprints:'Sprints', distance:'Distance', throws:'Throws', jumps:'Jumps', hurdles:'Hurdles', break:'Break' };
var LEVEL_NAME = { hs:'High school', d1:'College D1', d2:'College D2', d3:'College D3', w1:'Break Week 1', w2:'Break Week 2', w3:'Break Week 3', w4:'Break Week 4', coach:"Coach Willy's Break", style:"Made in Coach Willy's style", winter:"Coach Willy's Winter" };
function closest(el, sel){
  while(el){
    if(el.matches && el.matches(sel)) return el;
    el = el.parentElement;
  }
  return null;
}
function buildIndex(){
  var idx = [];
  try{
    var cards = document.querySelectorAll('article.workout-card');
    for(var i=0;i<cards.length;i++){
      var card = cards[i];
      var h = card.querySelector('h3');
      if(!h) continue;
      var sec = closest(card, '.view-section');
      var view = '';
      if(sec){ var m = /view-(\w+)/.exec(sec.className||''); if(m) view = m[1]; }
      var panel = closest(card, '.ev-level');
      var level = panel ? (panel.getAttribute('data-level-panel') || '') : '';
      var isLift = card.classList.contains('lift-card');
      idx.push({
        kind: isLift ? 'lift' : 'workout',
        title: h.textContent.trim(),
        sub: (isLift ? 'Lift · ' : 'Workout · ') + (VIEW_NAME[view] || view) + (level ? ' · ' + (LEVEL_NAME[level] || level) : ''),
        haystack: card.textContent || '',
        view: view, level: level, el: card
      });
    }
  }catch(e){}
  try{
    if(window.TrackKB && window.TrackKB.all){
      window.TrackKB.all.forEach(function(e){
        var hay = (e.points||[]).join(' ') + ' ' + (e.faults||[]).map(function(f){ return f.fault + ' ' + f.cue + ' ' + f.drill; }).join(' ');
        idx.push({ kind:'guide', title:e.name, sub:'Coaching guide · ' + (window.TrackKB.categoryName ? window.TrackKB.categoryName(e.category) : e.category),
          haystack: hay, view:'ai', kbId:e.id, kbCategory:e.category });
      });
    }
  }catch(e){}
  try{
    if(window.TrackLibrary && window.TrackLibrary.entries){
      window.TrackLibrary.entries.forEach(function(e){
        idx.push({ kind:'library', title:e.title, sub:'Library · ' + window.TrackLibrary.groupName(e.group),
          haystack: e.body + ' ' + (e.syn||[]).join(' '), view:'library', libraryId:e.id, libraryGroup:e.group });
      });
    }
  }catch(e){}
  try{
    if(window.TrackClassic && window.TrackClassic.content){
      var c = window.TrackClassic.content;
      Object.keys(c).forEach(function(k){
        var block = c[k];
        (block.cues||[]).forEach(function(cue){
          idx.push({ kind:'guide', title: cue[0], sub:'Guide · ' + (block.title || k),
            haystack: (cue[1]||'') + ' ' + (block.title||''), view:'guide' });
        });
      });
    }
  }catch(e){}
  return idx;
}
function search(q){
  if(!String(q||'').trim()) return [];
  return searchIndex(buildIndex(), q);
}

/* ---------- jump to a result ---------- */
function goToView(view){
  var btn = document.querySelector('.nav-item[data-view="' + view + '"]') ||
            document.querySelector('.tab-item[data-view="' + view + '"]');
  if(btn){ btn.click(); return true; }
  return false;
}
function flash(el){
  if(!el) return;
  el.classList.remove('search-flash');
  void el.offsetWidth; /* restart the animation */
  el.classList.add('search-flash');
  setTimeout(function(){ el.classList.remove('search-flash'); }, 2200);
}
function jump(result){
  if(!result) return false;
  if(result.el){
    /* workout or lift card: pick its level and its Workouts/Lifts
     * sub-tab first, then the tab — so the card is actually visible
     * when you land on it. A lift card hides under Workouts and a
     * workout hides under Lifts, so the kind comes from the card
     * itself (lift-card class), not from the caller. */
    var wrap = null;
    if(result.level && window.TrackLevels && window.TrackLevels.setEventLevel){
      wrap = closest(result.el, '.ev-wrap');
      if(wrap) window.TrackLevels.setEventLevel(wrap, result.level);
    }
    if(window.TrackKinds && window.TrackKinds.setEventKind){
      if(!wrap) wrap = closest(result.el, '.ev-wrap');
      if(wrap){
        var isLift = result.el.classList && result.el.classList.contains('lift-card');
        window.TrackKinds.setEventKind(wrap, isLift ? 'lifts' : 'workouts');
      }
    }
    /* v3.63.0: a coach card hidden by the Year 1 / Year 2 tab —
     * switch that tab's year to the card's year first, so the jump
     * lands on a visible card. A card with no data-coach-year is
     * not a coach card, so nothing changes for it. */
    if(window.TrackCoachYear && window.TrackCoachYear.setCoachYear){
      if(!wrap) wrap = closest(result.el, '.ev-wrap');
      if(wrap){
        var cy = result.el.getAttribute && result.el.getAttribute('data-coach-year');
        if(cy) window.TrackCoachYear.setCoachYear(wrap, cy);
      }
    }
    if(result.view) goToView(result.view);
    setTimeout(function(){
      result.el.scrollIntoView({ behavior:'smooth', block:'center' });
      flash(result.el);
    }, 450);
    return true;
  }
  if(result.kind === 'library'){
    goToView('library');
    setTimeout(function(){
      if(window.TrackLibraryUI && window.TrackLibraryUI.showEntry) window.TrackLibraryUI.showEntry(result.libraryId, result.libraryGroup);
    }, 450);
    return true;
  }
  if(result.kind === 'guide' && result.kbId){
    goToView('ai');
    setTimeout(function(){
      var f = $('aiKbFilter');
      if(f && result.kbCategory){ f.value = result.kbCategory; f.dispatchEvent(new Event('change')); }
      var list = $('aiKbList');
      if(list){ list.scrollIntoView({ behavior:'smooth', block:'start' }); flash(list); }
    }, 450);
    return true;
  }
  if(result.view) return goToView(result.view);
  return false;
}

/* ---------- UI ---------- */
function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
var KIND_LABEL = { workout:'Workout', lift:'Lift', guide:'Guide', library:'Library' };
function renderResults(q, results){
  var box = $('searchResults');
  if(!box) return;
  q = String(q||'').trim();
  if(!q){ box.hidden = true; box.innerHTML = ''; return; }
  var html = '';
  if(results.length){
    html += '<ul class="search-list">' + results.map(function(r){
      return '<li><button type="button" class="search-result" data-idx="' + results.indexOf(r) + '">' +
        '<span class="search-kind">' + esc(KIND_LABEL[r.kind] || r.kind) + '</span>' +
        '<span class="search-title">' + esc(r.title) + '</span>' +
        '<span class="search-sub">' + esc(r.sub || '') + '</span></button></li>';
    }).join('') + '</ul>';
  } else {
    html += '<p class="search-none">Nothing in the app matches &ldquo;' + esc(q) + '&rdquo;.</p>';
  }
  html += '<div class="search-web">' +
    '<span class="search-web-note">Not here? Search the web &mdash; opens in your browser:</span>' +
    '<button type="button" class="tm-btn tm-ghost search-web-btn" data-web="google">Google &ldquo;' + esc(q) + '&rdquo;</button>' +
    '<button type="button" class="tm-btn tm-ghost search-web-btn" data-web="video">YouTube &ldquo;' + esc(q) + '&rdquo;</button>' +
    '</div>';
  box.innerHTML = html;
  box.hidden = false;
  var last = results;
  box.querySelectorAll('.search-result').forEach(function(btn){
    btn.addEventListener('click', function(){
      var r = last[parseInt(btn.getAttribute('data-idx'), 10)];
      closeSearch();
      jump(r);
    });
  });
  box.querySelectorAll('.search-web-btn').forEach(function(btn){
    btn.addEventListener('click', function(){ openWeb(btn.getAttribute('data-web'), q); });
  });
}
function clear(){
  var input = $('globalSearch');
  if(input) input.value = '';
  var box = $('searchResults');
  if(box){ box.hidden = true; box.innerHTML = ''; }
}

/* ---------- mobile sheet: a thumb-reachable button opens the
 * search as a full-screen sheet (v3.54.0). On desktop the sheet
 * wrapper is display:contents, so open/close change nothing
 * visible — the bar stays under the top bar. */
function openSearch(){
  var sheet = $('searchSheet'), fab = $('searchFab'), input = $('globalSearch');
  if(sheet && sheet.classList) sheet.classList.add('search-open');
  if(document.body && document.body.classList) document.body.classList.add('search-open');
  if(fab) fab.setAttribute('aria-expanded', 'true');
  if(input && input.focus) input.focus();
}
function closeSearch(){
  var sheet = $('searchSheet'), fab = $('searchFab');
  if(sheet && sheet.classList) sheet.classList.remove('search-open');
  if(document.body && document.body.classList) document.body.classList.remove('search-open');
  if(fab) fab.setAttribute('aria-expanded', 'false');
  clear();
}
function init(){
  var input = $('globalSearch');
  if(!input || input.dataset.ready) return;
  input.dataset.ready = '1';
  var timer = null;
  input.addEventListener('input', function(){
    clearTimeout(timer);
    timer = setTimeout(function(){
      var q = input.value;
      renderResults(q, search(q));
    }, 150);
  });
  input.addEventListener('keydown', function(e){
    if(e.key === 'Escape'){ closeSearch(); input.blur(); }
    if(e.key === 'Enter'){
      var first = search(input.value)[0];
      if(first){ e.preventDefault(); closeSearch(); jump(first); }
    }
  });
  var wg = $('searchWebGoogle'), wv = $('searchWebYoutube');
  if(wg) wg.addEventListener('click', function(){ openWeb('google', input.value); });
  if(wv) wv.addEventListener('click', function(){ openWeb('video', input.value); });
  var fab = $('searchFab'), sc = $('searchClose'), sheet = $('searchSheet');
  if(fab) fab.addEventListener('click', openSearch);
  if(sc) sc.addEventListener('click', function(){ closeSearch(); input.blur(); });
  if(sheet) sheet.addEventListener('click', function(e){
    if(e.target === sheet) closeSearch();
  });
  document.addEventListener('click', function(e){
    var box = $('searchResults');
    if(!box || box.hidden) return;
    if(e.target.closest && (e.target.closest('#searchBar') || e.target.closest('#searchResults'))) return;
    box.hidden = true;
  });
}
window.TrackSearch = { search:search, searchIndex:searchIndex, buildIndex:buildIndex,
  googleUrl:googleUrl, youtubeUrl:youtubeUrl, openWeb:openWeb, jump:jump, clear:clear,
  openSearch:openSearch, closeSearch:closeSearch,
  _test:{ searchIndex:searchIndex, tokens:tokens, googleUrl:googleUrl, youtubeUrl:youtubeUrl } };
if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
