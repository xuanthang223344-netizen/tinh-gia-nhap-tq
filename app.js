(function () {
  'use strict';

  const PE = window.PricingEngine;
  const STORAGE_KEY = 'nhanhorder_calc_simple_v2';
  const LEGACY_KEY = 'nhanhorder_calc_current_v1';

  // ===== Formatters =====
  const fmtVnd = (n) => Math.round(Number(n) || 0).toLocaleString('vi-VN') + ' đ';
  const fmtNum = (n) => Math.round(Number(n) || 0).toLocaleString('vi-VN');
  const fmtCny = (n) => {
    const v = Number(n) || 0;
    return v.toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + ' ¥';
  };
  const fmtKg = (n) => {
    const v = Number(n) || 0;
    return v.toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + ' kg';
  };
  const fmtPct = (n) => (Number(n) || 0).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + '%';
  const esc = (s) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const uid = () => 'sp_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);

  function createItem(idx, defaults) {
    return {
      id: uid(),
      name: `Sản phẩm ${idx || 1}`,
      qty: 10,
      unitPriceCny: 20,
      domesticShipCny: 10,
      domesticShipMode: 'total', // 'total' | 'per_unit'
      weightKg: 0.2,
      weightUnitMode: 'per_unit', // 'per_unit' | 'total'
      lengthCm: '',
      widthCm: '',
      heightCm: '',
      dimUnitMode: 'total',
      showDims: false,
      showDetails: false,
      ...(defaults || {}),
    };
  }

  function createDefaultState(rate) {
    return {
      orderType: 'order',
      route: 'hn',
      exchangeRate: rate || 3600,
      vipLevel: 'thuong',
      enableInspection: false,
      enableWoodCrating: false,
      enableShockproof: false,
      customNegotiatedRatePerKg: 18000,
      items: [createItem(1)],
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && Array.isArray(p.items) && p.items.length > 0) {
          return { ...createDefaultState(), ...p };
        }
      }
      // Preserve user's exchange rate if they just set one in v1
      const legacy = localStorage.getItem(LEGACY_KEY);
      if (legacy) {
        const lp = JSON.parse(legacy);
        if (lp && Number(lp.exchangeRate) > 0) {
          return createDefaultState(Number(lp.exchangeRate));
        }
      }
    } catch (_) {}
    return createDefaultState();
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  let state = loadState();
  let lastRes = null;
  let toastTimer = null;

  function toast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  // ===== DOM Refs =====
  const els = {
    exchangeRateInput: document.getElementById('exchangeRateInput'),
    orderTypeSeg: document.getElementById('orderTypeSeg'),
    routeSeg: document.getElementById('routeSeg'),
    vipLevelSelect: document.getElementById('vipLevelSelect'),
    chkInspection: document.getElementById('chkInspection'),
    chkWoodCrating: document.getElementById('chkWoodCrating'),
    chkShockproof: document.getElementById('chkShockproof'),
    pillInspection: document.getElementById('pillInspection'),
    pillWood: document.getElementById('pillWood'),
    pillShock: document.getElementById('pillShock'),
    liveRateText: document.getElementById('liveRateText'),
    consignmentBanner: document.getElementById('consignmentBanner'),
    negotiableBanner: document.getElementById('negotiableBanner'),
    customNegotiatedRateInput: document.getElementById('customNegotiatedRateInput'),
    itemsList: document.getElementById('itemsList'),
    heroLabel: document.getElementById('heroLabel'),
    heroTag: document.getElementById('heroTag'),
    heroMainVal: document.getElementById('heroMainVal'),
    heroSubVal: document.getElementById('heroSubVal'),
    summaryList: document.getElementById('summaryList'),
    depositStrip: document.getElementById('depositStrip'),
    depositLbl: document.getElementById('depositLbl'),
    depositVal: document.getElementById('depositVal'),
    remainVal: document.getElementById('remainVal'),
    tariffModal: document.getElementById('tariffModal'),
    tariffBody: document.getElementById('tariffBody'),
  };

  function setSeg(container, val, accent) {
    container.querySelectorAll('button').forEach((b) => {
      const on = b.dataset.val === val;
      b.classList.toggle('active', on);
      if (accent) b.classList.toggle('accent-active', on);
    });
  }

  function syncControls() {
    els.exchangeRateInput.value = state.exchangeRate;
    els.vipLevelSelect.value = state.vipLevel;
    els.customNegotiatedRateInput.value = state.customNegotiatedRatePerKg;
    setSeg(els.orderTypeSeg, state.orderType, true);
    setSeg(els.routeSeg, state.route, false);

    const isCons = state.orderType === 'consignment';
    els.vipLevelSelect.disabled = isCons;
    els.chkInspection.disabled = isCons;
    els.chkWoodCrating.disabled = isCons;
    els.chkShockproof.disabled = isCons;

    els.chkInspection.checked = !isCons && state.enableInspection;
    els.chkWoodCrating.checked = !isCons && state.enableWoodCrating;
    els.chkShockproof.checked = !isCons && state.enableShockproof;

    els.pillInspection.classList.toggle('checked', els.chkInspection.checked);
    els.pillWood.classList.toggle('checked', els.chkWoodCrating.checked);
    els.pillShock.classList.toggle('checked', els.chkShockproof.checked);

    els.pillInspection.classList.toggle('disabled', isCons);
    els.pillWood.classList.toggle('disabled', isCons);
    els.pillShock.classList.toggle('disabled', isCons);
    els.consignmentBanner.classList.toggle('visible', isCons);
  }

  // ===== Render Product Cards =====
  function renderItems() {
    els.itemsList.innerHTML = state.items
      .map((it, idx) => {
        const shipLbl = it.domesticShipMode === 'per_unit' ? '¥/con' : '¥/lô';
        const kgLbl = it.weightUnitMode === 'per_unit' ? 'kg/con' : 'tổng kg';
        const hasDims = Number(it.lengthCm) > 0 && Number(it.widthCm) > 0 && Number(it.heightCm) > 0;

        return `
          <div class="item-card" data-id="${it.id}">
            <div class="item-body">
              <div class="item-top">
                <span class="item-num">${idx + 1}</span>
                <input type="text" class="item-name" data-field="name" value="${esc(it.name)}" placeholder="Tên sản phẩm..." />
                <button type="button" class="btn btn-xs" data-act="dims" title="Nhập Dài × Rộng × Cao (cm) nếu hàng cồng kềnh">
                  ${hasDims ? '✓ D×R×C' : 'D×R×C'}
                </button>
                ${
                  state.items.length > 1
                    ? `<button type="button" class="btn btn-icon" data-act="remove" title="Xóa sản phẩm">✕</button>`
                    : ''
                }
              </div>

              <div class="item-grid">
                <div class="field">
                  <label>Số lượng</label>
                  <div class="input-group">
                    <input type="number" data-field="qty" value="${it.qty}" min="0" step="1" />
                    <span class="suffix">sp</span>
                  </div>
                  <div class="hint num" data-out="qtyHint"></div>
                </div>

                <div class="field">
                  <label>Giá nhập TQ</label>
                  <div class="input-group">
                    <input type="number" data-field="unitPriceCny" value="${it.unitPriceCny}" min="0" step="0.1" />
                    <span class="suffix">¥/con</span>
                  </div>
                  <div class="hint num" data-out="priceHint"></div>
                </div>

                <div class="field">
                  <label>Ship nội địa TQ</label>
                  <div class="input-group has-toggle">
                    <input type="number" data-field="domesticShipCny" value="${it.domesticShipCny}" min="0" step="0.5" />
                    <button type="button" class="unit-toggle" data-act="ship-mode" title="Bấm để đổi ¥/lô hoặc ¥/con">${shipLbl}</button>
                  </div>
                  <div class="hint num" data-out="shipHint"></div>
                </div>

                <div class="field">
                  <label>Cân nặng</label>
                  <div class="input-group has-toggle">
                    <input type="number" data-field="weightKg" value="${it.weightKg}" min="0" step="0.05" />
                    <button type="button" class="unit-toggle" data-act="kg-mode" title="Bấm để đổi kg/con hoặc tổng kg">${kgLbl}</button>
                  </div>
                  <div class="hint num" data-out="kgHint"></div>
                </div>
              </div>

              <div class="dims-drawer ${it.showDims ? 'open' : ''}">
                <div class="field">
                  <label>Dài (cm)</label>
                  <div class="input-group">
                    <input type="number" data-field="lengthCm" value="${it.lengthCm}" min="0" step="1" placeholder="0" />
                    <span class="suffix">cm</span>
                  </div>
                </div>
                <div class="field">
                  <label>Rộng (cm)</label>
                  <div class="input-group">
                    <input type="number" data-field="widthCm" value="${it.widthCm}" min="0" step="1" placeholder="0" />
                    <span class="suffix">cm</span>
                  </div>
                </div>
                <div class="field">
                  <label>Cao (cm)</label>
                  <div class="input-group">
                    <input type="number" data-field="heightCm" value="${it.heightCm}" min="0" step="1" placeholder="0" />
                    <span class="suffix">cm</span>
                  </div>
                </div>
                <div class="field">
                  <label>Quy đổi (/7000)</label>
                  <div class="num" data-out="volOut" style="padding:6px 8px; background:#fff; border:1px solid var(--border); border-radius:7px; font-weight:700; font-size:12.5px; white-space:nowrap;">0 kg</div>
                </div>
              </div>
            </div>

            <div class="item-footer">
              <div class="item-landed">
                <span class="item-landed-lbl">Giá nhập về VN / 1 con:</span>
                <span class="item-landed-val num" data-out="unitCost">0 đ</span>
                <span class="item-landed-sub num" data-out="lotTotal"></span>
              </div>
              <button type="button" class="btn btn-xs" data-act="details">
                ${it.showDetails ? 'Ẩn chi tiết ▴' : 'Chi tiết ▾'}
              </button>
            </div>

            <div class="item-detail-drawer ${it.showDetails ? 'open' : ''}" data-out="detailBox"></div>
          </div>
        `;
      })
      .join('');
  }

  // ===== Recalculate & Update Outputs In-Place (Zero Focus Loss) =====
  function updateCalc() {
    saveState();
    lastRes = PE.calculateOrder({
      ...state,
      weightEntryMode: 'per_item',
      packageMode: 'consolidated',
      orderSharedDomesticShipCny: 0,
    });

    const res = lastRes;
    const s = res.summary;
    const cfg = res.config;

    els.negotiableBanner.classList.toggle('visible', s.isWeightNegotiable);
    els.liveRateText.textContent = `Cước cân: ${fmtNum(s.effectiveRatePerKg)}đ/kg (${fmtKg(s.orderChargeableKg)})`;

    // Update each product card
    res.items.forEach((it) => {
      const card = els.itemsList.querySelector(`[data-id="${it.id}"]`);
      if (!card) return;
      const u = it.breakdownPerUnit;
      const t = it.breakdownTotal;

      card.querySelector('[data-out="qtyHint"]').textContent = `Tiền hàng: ${fmtCny(it.goodsCny)}`;
      card.querySelector('[data-out="priceHint"]').textContent = `= ${fmtVnd(u.goodsVnd)}/con`;
      card.querySelector('[data-out="shipHint"]').textContent = `= ${fmtVnd(u.domesticShipVnd)}/con`;

      const kgHint = card.querySelector('[data-out="kgHint"]');
      if (it.isVolumetricUsed) {
        kgHint.className = 'hint num amber';
        kgHint.textContent = `Quy đổi ${fmtKg(it.volumetricWeightKg)} → ${fmtVnd(u.shippingFeeVnd)}/con`;
      } else {
        kgHint.className = 'hint num';
        kgHint.textContent = `${fmtKg(it.allocatedChargeableKg)} → ${fmtVnd(u.shippingFeeVnd)}/con`;
      }

      const volOut = card.querySelector('[data-out="volOut"]');
      if (volOut) {
        volOut.textContent = fmtKg(it.volumetricWeightKg);
        volOut.style.color = it.isVolumetricUsed ? 'var(--accent)' : 'var(--text)';
      }

      card.querySelector('[data-out="unitCost"]').textContent = fmtVnd(it.landedCostPerUnitVnd);
      card.querySelector('[data-out="lotTotal"]').textContent =
        `· Tổng lô: ${fmtVnd(t.totalLandedVnd)} (cước cân ${fmtVnd(u.shippingFeeVnd)}/con)`;

      const detailBox = card.querySelector('[data-out="detailBox"]');
      detailBox.innerHTML = `
        <table class="mini-table num">
          <tr><td>1. Tiền hàng trên web</td><td class="r">${fmtVnd(u.goodsVnd)} / con</td><td class="r">${fmtVnd(t.goodsVnd)}</td></tr>
          <tr><td>2. Ship nội địa TQ</td><td class="r">${fmtVnd(u.domesticShipVnd)} / con</td><td class="r">${fmtVnd(t.domesticShipVnd)}</td></tr>
          <tr><td>3. Phí mua hàng</td><td class="r">${fmtVnd(u.serviceFeeVnd)} / con</td><td class="r">${fmtVnd(t.serviceFeeVnd)}</td></tr>
          <tr><td>4. Phí cân nặng (${fmtKg(it.allocatedChargeableKg)} × ${fmtNum(s.effectiveRatePerKg)}đ)</td><td class="r">${fmtVnd(u.shippingFeeVnd)} / con</td><td class="r">${fmtVnd(t.shippingFeeVnd)}</td></tr>
          ${t.inspectionFeeVnd > 0 ? `<tr><td>5. Phí kiểm đếm</td><td class="r">${fmtVnd(u.inspectionFeeVnd)} / con</td><td class="r">${fmtVnd(t.inspectionFeeVnd)}</td></tr>` : ''}
          ${t.packagingFeeVnd > 0 ? `<tr><td>6. Đóng gỗ / Chống sốc</td><td class="r">${fmtVnd(u.packagingFeeVnd)} / con</td><td class="r">${fmtVnd(t.packagingFeeVnd)}</td></tr>` : ''}
          <tr class="sum"><td>Tổng giá nhập về VN</td><td class="r" style="color:var(--accent);">${fmtVnd(u.landedCostVnd)} / con</td><td class="r">${fmtVnd(t.totalLandedVnd)}</td></tr>
        </table>
      `;
    });

    // Update Right Summary Card
    const routeTxt = cfg.route === 'hcm' ? 'HCM' : 'HN';
    els.heroTag.textContent =
      cfg.orderType === 'consignment'
        ? `KÝ GỬI · ${routeTxt}`
        : `ORDER · ${cfg.vipLevel.name.toUpperCase()} · ${routeTxt}`;

    if (res.items.length === 1) {
      els.heroLabel.textContent = 'GIÁ NHẬP VỀ VN / 1 CON';
      els.heroMainVal.textContent = fmtVnd(res.items[0].landedCostPerUnitVnd);
      els.heroSubVal.textContent = `Tổng đơn (${s.totalQty} sp): ${fmtVnd(s.totalOrderCostVnd)} · ${fmtKg(s.orderChargeableKg)}`;
    } else {
      els.heroLabel.textContent = `TỔNG VỐN CẢ ĐƠN (${res.items.length} MÃ)`;
      els.heroMainVal.textContent = fmtVnd(s.totalOrderCostVnd);
      els.heroSubVal.textContent = `${s.totalQty} sp · ${fmtKg(s.orderChargeableKg)} · TB ${fmtVnd(s.avgLandedCostPerUnitVnd)}/con`;
    }

    // 6 cost lines
    let svcNote = 'Ký gửi: miễn phí';
    if (cfg.orderType === 'order') {
      if (s.serviceTier.rate === 0 && s.totalGoodsVnd >= 300_000_000) {
        svcNote = 'Đơn ≥ 300tr: Free 0%';
      } else if (s.totalGoodsVnd > 0) {
        const ck = cfg.vipLevel.serviceDiscount > 0 ? ` · CK -${Math.round(cfg.vipLevel.serviceDiscount * 100)}%` : '';
        const floor = s.minServiceFeeApplied ? ' · Tối thiểu 10k' : '';
        svcNote = `Bậc ${fmtPct(s.serviceTier.rate * 100)}${ck}${floor}`;
      } else {
        svcNote = '0%';
      }
    }

    const weightFlags = [];
    if (s.orderVolumetricUsed) weightFlags.push('quy đổi');
    if (s.orderMinWeightRounded) weightFlags.push('tròn 0,5kg');
    const weightSub = `${fmtKg(s.orderChargeableKg)} × ${fmtNum(s.effectiveRatePerKg)}đ/kg${weightFlags.length ? ` (${weightFlags.join(', ')})` : ''}`;

    const inspSub = cfg.enableInspection
      ? `${s.totalQty} sp × ${fmtNum(s.effectiveInspectionRatePerUnit)}đ`
      : 'Không chọn';

    const packParts = [];
    if (cfg.enableWoodCrating && s.woodCratingFeeCny > 0) packParts.push(`Gỗ ${fmtCny(s.woodCratingFeeCny)}`);
    if (cfg.enableShockproof && s.shockproofFeeCny > 0) packParts.push(`Sốc ${fmtCny(s.shockproofFeeCny)}`);
    const packSub = packParts.length ? packParts.join(' + ') : 'Không chọn';

    els.summaryList.innerHTML = `
      <div class="sum-row">
        <div><div class="sum-name">1. Tiền hàng web</div><div class="sum-sub num">${fmtCny(s.totalGoodsCny)} × ${fmtNum(cfg.exchangeRate)}đ</div></div>
        <div class="sum-val num">${fmtVnd(s.totalGoodsVnd)}</div>
      </div>
      <div class="sum-row">
        <div><div class="sum-name">2. Ship nội địa TQ</div><div class="sum-sub num">${fmtCny(s.totalDomesticShipCny)}</div></div>
        <div class="sum-val num">${fmtVnd(s.totalDomesticShipVnd)}</div>
      </div>
      <div class="sum-row ${s.serviceFeeVnd === 0 ? 'muted' : ''}">
        <div><div class="sum-name">3. Phí mua hàng</div><div class="sum-sub">${svcNote}</div></div>
        <div class="sum-val num">${fmtVnd(s.serviceFeeVnd)}</div>
      </div>
      <div class="sum-row">
        <div><div class="sum-name">4. Phí cân nặng TQ → ${routeTxt}</div><div class="sum-sub num">${weightSub}</div></div>
        <div class="sum-val num" style="color:var(--amber);">${fmtVnd(s.shippingFeeVnd)}</div>
      </div>
      <div class="sum-row ${s.inspectionFeeVnd === 0 ? 'muted' : ''}">
        <div><div class="sum-name">5. Phí kiểm đếm</div><div class="sum-sub num">${inspSub}</div></div>
        <div class="sum-val num">${fmtVnd(s.inspectionFeeVnd)}</div>
      </div>
      <div class="sum-row ${s.totalPackagingFeeVnd === 0 ? 'muted' : ''}">
        <div><div class="sum-name">6. Đóng gỗ &amp; Chống sốc</div><div class="sum-sub num">${packSub}</div></div>
        <div class="sum-val num">${fmtVnd(s.totalPackagingFeeVnd)}</div>
      </div>
    `;

    if (cfg.orderType === 'order') {
      els.depositStrip.style.display = 'grid';
      els.depositLbl.textContent = `Đặt cọc (${Math.round(cfg.vipLevel.depositRate * 100)}%)`;
      els.depositVal.textContent = fmtVnd(s.minDepositVnd);
      els.remainVal.textContent = fmtVnd(s.remainingPaymentVnd);
    } else {
      els.depositStrip.style.display = 'none';
    }
  }

  // ===== Tariff Modal =====
  function renderTariffModal() {
    if (!lastRes) return;
    const s = lastRes.summary;
    const cfg = lastRes.config;
    const isOrder = cfg.orderType === 'order';
    const vipCol = cfg.vipLevel.weightColIndex;

    const weightTbl = (routeKey, title) => {
      const activeRoute = isOrder && cfg.route === routeKey;
      return `
        <div>
          <h3 class="ref-title">${title}</h3>
          <table class="ref-table num">
            <thead><tr><th>Cân nặng</th><th class="r">Thường</th><th class="r">Đồng–Bạc</th><th class="r">Vàng–BK</th><th class="r">KC–Master</th></tr></thead>
            <tbody>
              ${PE.ORDER_WEIGHT_TIERS[routeKey]
                .map((t) => {
                  const rOn = activeRoute && s.weightTier.id === t.id;
                  return `<tr class="${rOn ? 'active-tier' : ''}">
                    <td>${t.label}</td>
                    ${t.rates
                      .map(
                        (r, i) =>
                          `<td class="r ${rOn && i === vipCol ? 'active-cell' : ''}">${r ? fmtNum(r) + 'đ' : 'Thương lượng'}</td>`
                      )
                      .join('')}
                  </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      `;
    };

    els.tariffBody.innerHTML = `
      <div>
        <h3 class="ref-title">1. Phí mua hàng (Order · Tối thiểu 10.000đ, trừ đơn ≥ 300tr miễn phí)</h3>
        <table class="ref-table num">
          <thead><tr><th>Giá trị đơn hàng</th><th class="r">Phí dịch vụ</th></tr></thead>
          <tbody>
            ${PE.SERVICE_FEE_TIERS.map(
              (t) => `<tr class="${isOrder && s.serviceTier.id === t.id ? 'active-tier' : ''}">
                <td>${t.label}</td><td class="r">${t.rate === 0 ? '0% (Miễn phí)' : fmtPct(t.rate * 100)}</td>
              </tr>`
            ).join('')}
          </tbody>
        </table>
      </div>

      ${weightTbl('hn', '2A. Cước cân nặng Order: TQ → Hà Nội (quy đổi D×R×C/7000, <0,5kg tròn 0,5kg)')}
      ${weightTbl('hcm', '2B. Cước cân nặng Order: TQ → TP.HCM (≥20kg giao tận nhà)')}

      <div>
        <h3 class="ref-title">3. Khách hàng thân thiết (CK dịch vụ &amp; kiểm đếm · % Đặt cọc)</h3>
        <table class="ref-table num">
          <thead><tr><th>Cấp</th><th>Tích lũy</th><th class="r">CK DV &amp; KĐ</th><th class="r">Đặt cọc</th></tr></thead>
          <tbody>
            ${PE.VIP_LEVELS.map(
              (v) => `<tr class="${isOrder && cfg.vipLevel.id === v.id ? 'active-tier' : ''}">
                <td><strong>${v.name}</strong></td><td>${v.accumulation}</td>
                <td class="r">${Math.round(v.serviceDiscount * 100)}%</td>
                <td class="r">${Math.round(v.depositRate * 100)}%</td>
              </tr>`
            ).join('')}
          </tbody>
        </table>
      </div>

      <div>
        <h3 class="ref-title">4 &amp; 5. Kiểm đếm &amp; Đóng gỗ / Chống sốc (Tùy chọn cho Order)</h3>
        <table class="ref-table num" style="margin-bottom:8px;">
          <thead><tr><th>Số lượng / đơn</th><th class="r">Kiểm đếm / sp</th></tr></thead>
          <tbody>
            ${PE.INSPECTION_TIERS.map(
              (t) => `<tr class="${cfg.enableInspection && s.inspectionTier.id === t.id ? 'active-tier' : ''}">
                <td>${t.label}</td><td class="r">${fmtNum(t.rate)}đ</td>
              </tr>`
            ).join('')}
          </tbody>
        </table>
        <table class="ref-table num">
          <thead><tr><th>Đóng gói</th><th class="r">Kg đầu</th><th class="r">Kg tiếp theo</th></tr></thead>
          <tbody>
            <tr class="${cfg.enableWoodCrating ? 'active-tier' : ''}"><td>Đóng gỗ</td><td class="r">20 tệ</td><td class="r">0,8 tệ</td></tr>
            <tr class="${cfg.enableShockproof ? 'active-tier' : ''}"><td>Chống sốc</td><td class="r">5 tệ</td><td class="r">0,68 tệ</td></tr>
          </tbody>
        </table>
      </div>

      <div>
        <h3 class="ref-title">6. Hàng Ký Gửi (Kho Bằng Tường · Mất hàng đền 150k/kg · Khai sai 200k/kg)</h3>
        <table class="ref-table num">
          <thead><tr><th>Mức cân nặng</th><th class="r">Hà Nội</th><th class="r">TP.HCM</th></tr></thead>
          <tbody>
            ${PE.CONSIGNMENT_WEIGHT_TIERS.map((t) => {
              const on = !isOrder && s.weightTier.id === t.id;
              return `<tr class="${on ? 'active-tier' : ''}">
                <td>${t.label}</td>
                <td class="r ${on && cfg.route === 'hn' ? 'active-cell' : ''}">${t.hn ? fmtNum(t.hn) + 'đ' : 'Thương lượng'}</td>
                <td class="r ${on && cfg.route === 'hcm' ? 'active-cell' : ''}">${t.hcm ? fmtNum(t.hcm) + 'đ' : 'Thương lượng'}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  // ===== Copy & Export =====
  function copyResult() {
    if (!lastRes) return;
    const s = lastRes.summary;
    const cfg = lastRes.config;
    const lines = [
      `TÍNH GIÁ NHẬP TQ → VN (${cfg.orderType === 'consignment' ? 'Ký gửi' : `Order - ${cfg.vipLevel.name}`} · ${cfg.route === 'hcm' ? 'HCM' : 'Hà Nội'} · Tỷ giá ${fmtNum(cfg.exchangeRate)}đ/¥)`,
      ...lastRes.items.map(
        (it, i) =>
          `${i + 1}. ${it.name} (SL ${it.qty}): Giá nhập VN ${fmtVnd(it.landedCostPerUnitVnd)}/con | Tổng lô ${fmtVnd(it.breakdownTotal.totalLandedVnd)}`
      ),
      `---`,
      `Tiền hàng: ${fmtVnd(s.totalGoodsVnd)} | Ship TQ: ${fmtVnd(s.totalDomesticShipVnd)} | Phí mua hàng: ${fmtVnd(s.serviceFeeVnd)} | Cước cân (${fmtKg(s.orderChargeableKg)} × ${fmtNum(s.effectiveRatePerKg)}đ): ${fmtVnd(s.shippingFeeVnd)}`,
      `TỔNG CHI PHÍ VỀ VN: ${fmtVnd(s.totalOrderCostVnd)}`,
    ];
    const txt = lines.join('\n');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(() => toast('Đã copy kết quả!'));
    } else {
      const ta = document.createElement('textarea');
      ta.value = txt;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      toast('Đã copy kết quả!');
    }
  }

  function exportCsv() {
    if (!lastRes) return;
    const s = lastRes.summary;
    const rows = [
      ['Sản phẩm', 'SL', 'Giá TQ (¥)', 'Tiền hàng/con', 'Ship TQ/con', 'Phí mua hàng/con', 'Cước cân/con', 'KĐ+Đóng gói/con', 'GIÁ NHẬP VN / 1 CON', 'Tổng vốn lô'],
      ...lastRes.items.map((it) => {
        const u = it.breakdownPerUnit;
        return [
          it.name,
          it.qty,
          it.unitPriceCny,
          Math.round(u.goodsVnd),
          Math.round(u.domesticShipVnd),
          Math.round(u.serviceFeeVnd),
          Math.round(u.shippingFeeVnd),
          Math.round(u.inspectionFeeVnd + u.packagingFeeVnd),
          Math.round(it.landedCostPerUnitVnd),
          Math.round(it.breakdownTotal.totalLandedVnd),
        ];
      }),
      ['TỔNG CỘNG', s.totalQty, '', Math.round(s.totalGoodsVnd), Math.round(s.totalDomesticShipVnd), Math.round(s.serviceFeeVnd), Math.round(s.shippingFeeVnd), Math.round(s.inspectionFeeVnd + s.totalPackagingFeeVnd), '', Math.round(s.totalOrderCostVnd)],
    ];
    const csv =
      '\uFEFF' +
      rows
        .map((r) => r.map((c) => (/[",\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : c)).join(','))
        .join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    a.download = 'tinh-gia-nhap-tq.csv';
    a.click();
    toast('Đã xuất file Excel (.csv)!');
  }

  // ===== Events =====
  els.exchangeRateInput.addEventListener('input', (e) => {
    state.exchangeRate = Number(e.target.value) || 0;
    updateCalc();
  });

  els.orderTypeSeg.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-val]');
    if (!b) return;
    state.orderType = b.dataset.val;
    syncControls();
    updateCalc();
  });

  els.routeSeg.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-val]');
    if (!b) return;
    state.route = b.dataset.val;
    syncControls();
    updateCalc();
  });

  els.vipLevelSelect.addEventListener('change', (e) => {
    state.vipLevel = e.target.value;
    updateCalc();
  });

  [
    ['chkInspection', 'enableInspection', 'pillInspection'],
    ['chkWoodCrating', 'enableWoodCrating', 'pillWood'],
    ['chkShockproof', 'enableShockproof', 'pillShock'],
  ].forEach(([chk, key, pill]) => {
    els[chk].addEventListener('change', (e) => {
      state[key] = e.target.checked;
      els[pill].classList.toggle('checked', e.target.checked);
      updateCalc();
    });
  });

  els.customNegotiatedRateInput.addEventListener('input', (e) => {
    state.customNegotiatedRatePerKg = Number(e.target.value) || 0;
    updateCalc();
  });

  document.getElementById('btnAddItem').addEventListener('click', () => {
    state.items.push(createItem(state.items.length + 1));
    renderItems();
    updateCalc();
  });

  document.getElementById('btnReset').addEventListener('click', () => {
    state = createDefaultState(state.exchangeRate || 3600);
    syncControls();
    renderItems();
    updateCalc();
    toast('Đã làm mới bảng tính!');
  });

  els.itemsList.addEventListener('input', (e) => {
    const f = e.target.dataset.field;
    if (!f) return;
    const card = e.target.closest('.item-card');
    const it = state.items.find((x) => x.id === card.dataset.id);
    if (!it) return;
    it[f] = f === 'name' ? e.target.value : e.target.value === '' ? '' : Number(e.target.value);
    updateCalc();
  });

  els.itemsList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const card = btn.closest('.item-card');
    const idx = state.items.findIndex((x) => x.id === card.dataset.id);
    if (idx === -1) return;
    const it = state.items[idx];
    const act = btn.dataset.act;

    if (act === 'remove' && state.items.length > 1) {
      state.items.splice(idx, 1);
      renderItems();
      updateCalc();
    } else if (act === 'ship-mode') {
      it.domesticShipMode = it.domesticShipMode === 'per_unit' ? 'total' : 'per_unit';
      renderItems();
      updateCalc();
    } else if (act === 'kg-mode') {
      it.weightUnitMode = it.weightUnitMode === 'per_unit' ? 'total' : 'per_unit';
      renderItems();
      updateCalc();
    } else if (act === 'dims') {
      it.showDims = !it.showDims;
      renderItems();
      updateCalc();
    } else if (act === 'details') {
      it.showDetails = !it.showDetails;
      card.querySelector('[data-out="detailBox"]').classList.toggle('open', it.showDetails);
      btn.textContent = it.showDetails ? 'Ẩn chi tiết ▴' : 'Chi tiết ▾';
      saveState();
    }
  });

  document.getElementById('btnOpenTariff').addEventListener('click', () => {
    renderTariffModal();
    els.tariffModal.classList.add('open');
  });
  document.getElementById('btnCloseTariff').addEventListener('click', () => {
    els.tariffModal.classList.remove('open');
  });
  els.tariffModal.addEventListener('click', (e) => {
    if (e.target === els.tariffModal) els.tariffModal.classList.remove('open');
  });

  document.getElementById('btnCopy').addEventListener('click', copyResult);
  document.getElementById('btnExportCsv').addEventListener('click', exportCsv);

  // ===== Init =====
  syncControls();
  renderItems();
  updateCalc();
})();
