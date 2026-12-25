// ===== 로드맵 화면 — 메인 메뉴의 "로드맵"이 창(iframe, ?embed=1)으로 띄운다 (js/settings-window.js). 내용은 js/roadmap-data.js =====
/* global i18n */
    const roadmapData = window.roadmapData; // js/roadmap-data.js

    function escapeHTML(value) {
      return String(value)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#039;');
    }

    // 로드맵은 큰 버전(0 · 1 · 2)마다 한 줄. 한 줄 안에 x.0 ~ x.9 구간이 이어지고,
    // 구간 제목은 가로로 스크롤해도 그 구간이 끝날 때까지 왼쪽에 붙어 따라온다(position: sticky).
    function majorOf(sectionKey) {
      return sectionKey.split('.')[0];
    }

    function getSectionKeys(major) {
      return Object.keys(roadmapData).filter(key => majorOf(key) === major);
    }

    // 카드에는 날짜 + 요약(summary)만. 요약이 없으면 설명의 항목을 그대로 쓴다.
    function cardDate(item) {
      return String(item.desc || '').split('<br>')[0].trim();
    }

    // 설명(desc)을 구조로: 첫 줄은 날짜, "- "로 시작하면 항목, 그 밖의 글자 줄은 소제목(예: "앞으로 (예정)")
    function parseDesc(item) {
      const lines = String(item.desc || '').split('<br>').map(l => l.trim());
      const date = lines.shift() || '';
      const groups = [{ heading: '', items: [] }];
      lines.forEach(l => {
        if (!l) return;
        if (/^-\s/.test(l)) groups[groups.length - 1].items.push(l.replace(/^-\s*/, ''));
        else groups.push({ heading: l, items: [] });
      });
      return { date, groups: groups.filter(g => g.heading || g.items.length) };
    }

    function statusChip(item) {
      const st = item.status || 'future';
      return `<span class="rd-status rd-status-${st}">${escapeHTML(i18n('roadmap.st.' + st))}</span>`;
    }

    // 항목 수: 진행 중 카드는 "완료 n · 예정 m"(소제목 "앞으로" 아래는 예정), 나머지는 "n개 항목"
    function countText(item) {
      const { groups } = parseDesc(item);
      const planned = groups.filter(g => /앞으로|예정/.test(g.heading)).reduce((n, g) => n + g.items.length, 0);
      const total = groups.reduce((n, g) => n + g.items.length, 0);
      if (planned && total - planned) return `${i18n('roadmap.st.done')} ${total - planned} · ${i18n('roadmap.st.future')} ${planned}`;
      return total ? i18n('roadmap.items', { n: total }) : '';
    }

    function cardBodyHTML(item) {
      const list = item.summary || parseDesc(item).groups.flatMap(g => g.items);
      const lis = list.map(line => `<li>${item.summary ? escapeHTML(line) : line}</li>`).join('');
      return lis ? `<ul class="rd-points">${lis}</ul>` : '';
    }

    // 카드 제목 배치: 윗줄에 작은 버전 번호, 아랫줄에 제목, 끝의 "..."는 흐린 부제목
    // 예) 1.6.0 - 테니스 코트의 맹세 "Serment du Jeu de paume" → 1.6.0 / 테니스 코트의 맹세 / Serment du Jeu de paume
    // cardName: 카드에서만 쓰는 제목(줄바꿈 <br> 허용) — 화면이 한국어일 때만 (번역된 제목에는 원래 제목을 씀)
    function cardTitleHTML(title, cardName) {
      let rest = String(title);
      let html = '';
      const nameHTML = n => (cardName ? cardName.split('<br>').map(escapeHTML).join('<br>') : escapeHTML(n));
      // 이름 없이 번호만 있는 카드(예: 1.7.1)도 번호를 크게
      const bare = rest.match(/^(\d+\.\d+\.[0-9A-Za-z]+)$/);
      if (bare) return `<span class="rd-ver">${escapeHTML(bare[1])}</span>`;
      const v = rest.match(/^(\d+\.\d+\.[0-9A-Za-z]+)\s+-\s+(.+)$/);
      if (v) {
        html += `<span class="rd-ver">${escapeHTML(v[1])}</span>`;
        rest = v[2];
      }
      const q = rest.match(/^(.*?)\s*"([^"]+)"\s*$/);
      if (q) return html + `<span class="rd-name">${nameHTML(q[1])}</span><span class="rd-subtitle">${escapeHTML(q[2])}</span>`;
      return html + `<span class="rd-name">${nameHTML(rest)}</span>`;
    }

    function versionOfTitle(title) {
      return String(title).split(' - ')[0].trim();
    }

    function renderRoadmap(major, focusCurrent) {
      const track = document.getElementById('roadmapTrack');
      const viewport = document.getElementById('roadmapViewport');
      if (!track || !viewport) return;

      track.innerHTML = '';

      getSectionKeys(major).forEach(key => {
        const data = roadmapData[key];
        const section = document.createElement('section');
        section.className = 'rd-section';
        section.dataset.section = key;

        const title = document.createElement('h1');
        title.className = 'rd-section-title';
        title.textContent = data.title;
        section.appendChild(title);

        const row = document.createElement('div');
        row.className = 'rd-section-cards';

        data.cards.forEach(item => {
          const article = document.createElement('article');
          article.className = `rd-card ${item.status || 'future'}`;
          if (item.summary) {
            article.classList.add('has-detail');
            article.tabIndex = 0;
            article.setAttribute('role', 'button');
            article.addEventListener('click', () => openDetail(item));
            article.addEventListener('keydown', e => {
              if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(item); }
            });
          }
          const date = cardDate(item);
          const count = item.summary ? countText(item) : '';
          article.innerHTML = `
            <div class="rd-meta">${statusChip(item)}${date ? `<span class="rd-date">${escapeHTML(date)}</span>` : ''}</div>
            <h2 class="rd-title">${cardTitleHTML(item.title, item.cardName)}</h2>
            <div class="rd-desc">${cardBodyHTML(item)}</div>
            ${item.summary ? `<div class="rd-foot"><span class="rd-count">${escapeHTML(count)}</span><span class="rd-more">${escapeHTML(i18n('roadmap.more'))}</span></div>` : ''}
          `;
          row.appendChild(article);
        });

        // 아직 정하지 않은 버전은 번호만 적힌 흐린 카드로 자리를 채운다 (예: 1.6.2 ~ 1.6.9)
        const used = new Set(data.cards.map(item => versionOfTitle(item.title)));
        for (let i = 0; i < (data.slots || 0); i++) {
          const version = `${key}.${i}`;
          if (used.has(version) || row.children.length >= data.slots) continue;
          const slot = document.createElement('article');
          slot.className = 'rd-card placeholder';
          slot.setAttribute('aria-hidden', 'true');
          slot.innerHTML = `<h2 class="rd-title">${escapeHTML(version)}</h2>`;
          row.appendChild(slot);
        }

        section.appendChild(row);
        track.appendChild(section);
      });

      document.querySelectorAll('.rd-version-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.major === major);
      });

      syncRoadmapSize();
      viewport.scrollLeft = 0;
      if (focusCurrent) {
        const current = Array.from(track.querySelectorAll('.rd-card.current')).pop();
        if (current) {
          // 진행 중인 카드를 왼쪽에서 두 번째 칸쯤에 오도록 (좁은 화면에서는 맨 왼쪽)
          const vpRect = viewport.getBoundingClientRect();
          const cardRect = current.getBoundingClientRect();
          const lead = vpRect.width < cardRect.width * 2.5 ? 0 : cardRect.width * 1.1;
          viewport.scrollLeft = Math.max(0, cardRect.left - vpRect.left - lead);
        }
      }
    }

    function syncRoadmapSize() {
      const viewport = document.getElementById('roadmapViewport');
      const track = document.getElementById('roadmapTrack');
      if (!viewport || !track) return;

      const gap = parseFloat(getComputedStyle(track).columnGap) || 14;
      const viewportWidth = viewport.clientWidth;
      const visibleCards = 5;
      const minCardWidth = viewportWidth <= 880
        ? Math.min(260, Math.max(160, viewportWidth * 0.72))
        : 200;
      const naturalCardWidth = (viewportWidth - gap * (visibleCards - 1)) / visibleCards;
      track.style.setProperty('--rd-card-w', Math.max(minCardWidth, naturalCardWidth) + 'px');
      requestAnimationFrame(fitCardPoints);
    }

    // 카드 요약이 카드 높이를 넘으면 잘리지 않게 들어가는 만큼만 보여 주고 나머지는 "외 N개"로 (전체는 자세히 보기 창에)
    function fitCardPoints() {
      document.querySelectorAll('#roadmapTrack .rd-card .rd-desc').forEach(desc => {
        const ul = desc.querySelector('.rd-points');
        if (!ul) return;
        if (!ul._all) ul._all = Array.from(ul.children).filter(li => !li.classList.contains('rd-points-more')).map(li => li.outerHTML);
        const all = ul._all;
        ul.innerHTML = all.join('');
        if (desc.scrollHeight <= desc.clientHeight + 1 || all.length < 2) return;
        const more = document.createElement('li');
        more.className = 'rd-points-more';
        for (let keep = all.length - 1; keep >= 1; keep--) {
          ul.innerHTML = all.slice(0, keep).join('');
          more.textContent = i18n('roadmap.rest', { n: all.length - keep });
          ul.appendChild(more);
          if (desc.scrollHeight <= desc.clientHeight + 1) break;
        }
      });
    }

    // 세로 휠을 가로 이동으로: 아래로 굴리면 오른쪽, 위로 굴리면 왼쪽
    function initWheelScroll() {
      const viewport = document.getElementById('roadmapViewport');
      if (!viewport) return;
      viewport.addEventListener('wheel', e => {
        if (e.ctrlKey) return;
        if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
        const unit = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? viewport.clientWidth : 1;
        viewport.scrollLeft += e.deltaY * unit;
        e.preventDefault();
      }, { passive: false });
    }

    // 자세한 설명: 카드를 누르면 화면 위에 떠 있는 창으로 항목 전체를 보여준다 (항목이 많으면 찾기 칸)
    function openDetail(item) {
      closeDetail();
      const { date, groups } = parseDesc(item);
      const total = groups.reduce((n, g) => n + g.items.length, 0);
      const body = groups.map(g => `
          <section class="rd-detail-group${/앞으로|예정/.test(g.heading) ? ' planned' : ''}">
            ${g.heading ? `<h3 class="rd-detail-sub">${escapeHTML(g.heading)} <span class="rd-detail-n">${g.items.length}</span></h3>` : ''}
            <ul class="rd-points rd-detail-list">${g.items.map(raw => {
              const fix = /^고친 점:\s*/.test(raw);
              const text = raw;
              return `<li${fix ? ' class="fix"' : ''}>${fix ? `<span class="rd-tag">${escapeHTML(i18n('roadmap.fixed'))}</span>` : ''}${fix ? text.replace(/^고친 점:\s*/, '') : text}</li>`;
            }).join('')}</ul>
          </section>`).join('');
      const layer = document.createElement('div');
      layer.className = 'rd-detail-layer';
      layer.id = 'rdDetailLayer';
      layer.innerHTML = `
        <div class="rd-detail rd-card ${item.status || 'future'}" role="dialog" aria-modal="true">
          <div class="rd-detail-head">
            <div class="rd-detail-headtext">
              <div class="rd-meta">${statusChip(item)}${date ? `<span class="rd-date">${escapeHTML(date)}</span>` : ''}${total ? `<span class="rd-count">${escapeHTML(countText(item))}</span>` : ''}</div>
              <h2 class="rd-title">${cardTitleHTML(item.title, item.cardName)}</h2>
            </div>
            <button data-ic class="rd-detail-close" type="button" aria-label="${escapeHTML(i18n('sim.main.2'))}">✕</button>
          </div>
          ${total > 10 ? `<input class="rd-detail-search" type="search" placeholder="${escapeHTML(i18n('roadmap.find'))}" aria-label="${escapeHTML(i18n('roadmap.find'))}">` : ''}
          <div class="rd-desc rd-detail-body">${body}<p class="rd-detail-empty" hidden>${escapeHTML(i18n('roadmap.none'))}</p></div>
        </div>
      `;
      layer.addEventListener('click', e => { if (e.target === layer) closeDetail(); });
      layer.querySelector('.rd-detail-close').addEventListener('click', closeDetail);
      const search = layer.querySelector('.rd-detail-search');
      if (search) search.addEventListener('input', () => {
        const q = search.value.trim().toLowerCase();
        let shown = 0;
        layer.querySelectorAll('.rd-detail-group').forEach(g => {
          let n = 0;
          g.querySelectorAll('li').forEach(li => { const on = !q || li.textContent.toLowerCase().includes(q); li.hidden = !on; if (on) n++; });
          g.hidden = n === 0; shown += n;
        });
        layer.querySelector('.rd-detail-empty').hidden = shown > 0;
      });
      document.body.appendChild(layer);
      (search || layer.querySelector('.rd-detail-close')).focus();
    }

    function closeDetail() {
      const layer = document.getElementById('rdDetailLayer');
      if (layer) layer.remove();
    }

    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      if (document.getElementById('rdDetailLayer')) closeDetail();
      else if (document.documentElement.classList.contains('settings-embed')) try { window.parent.closeRoadmap(); } catch (err) { /* 게임 화면 아님 */ }
    });

    document.querySelectorAll('.rd-version-btn').forEach(btn => {
      btn.addEventListener('click', () => renderRoadmap(btn.dataset.major, false));
    });

    // 가장 마지막 "현재 진행 중"(status:'current') 카드가 속한 큰 버전을 기본으로 열고 그 카드로 이동
    function getDefaultMajor() {
      const keys = Object.keys(roadmapData);
      for (let i = keys.length - 1; i >= 0; i--) {
        if (roadmapData[keys[i]].cards.some(card => card.status === 'current')) return majorOf(keys[i]);
      }
      return majorOf(keys[keys.length - 1]);
    }

    initWheelScroll();
    window.addEventListener('load', () => renderRoadmap(getDefaultMajor(), true));
    window.addEventListener('resize', syncRoadmapSize);
