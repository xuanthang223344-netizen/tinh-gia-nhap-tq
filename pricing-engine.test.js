const assert = require('assert');
const PE = require('./pricing-engine.js');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    failed++;
    console.error(`  [FAIL] ${name}`);
    console.error(`         ${err.message}`);
  }
}

function approxEqual(actual, expected, eps = 0.01, msg = '') {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${msg ? msg + ': ' : ''}Expected ${expected}, got ${actual}`
  );
}

console.log('\n=== Testing PricingEngine (nhanhorder.com) ===\n');

test('1. Service fee tiers & minimum 10,000 VND floor', () => {
  // Small order: 10 CNY * 3600 = 36,000 VND -> 3% = 1,080 -> rounded to 10,000 VND
  const r1 = PE.calculateOrder({
    orderType: 'order',
    route: 'hn',
    exchangeRate: 3600,
    vipLevel: 'thuong',
    items: [{ name: 'SP nhỏ', qty: 1, unitPriceCny: 10, domesticShipCny: 0, weightKg: 0.2 }],
  });
  assert.strictEqual(r1.summary.serviceTier.rate, 0.03);
  assert.strictEqual(r1.summary.serviceFeeVnd, 10000);
  assert.strictEqual(r1.summary.minServiceFeeApplied, true);

  // Order >= 2M and < 50M: 1000 CNY * 3600 = 3,600,000 VND -> 2.5% = 90,000 VND
  const r2 = PE.calculateOrder({
    orderType: 'order',
    route: 'hn',
    exchangeRate: 3600,
    vipLevel: 'thuong',
    items: [{ name: 'SP vừa', qty: 10, unitPriceCny: 100, domesticShipCny: 0, weightKg: 1 }],
  });
  assert.strictEqual(r2.summary.serviceTier.rate, 0.025);
  assert.strictEqual(r2.summary.serviceFeeVnd, 90000);
  assert.strictEqual(r2.summary.minServiceFeeApplied, false);

  // Order >= 50M and < 200M: 1.5%
  const r3 = PE.calculateOrder({
    orderType: 'order',
    route: 'hn',
    exchangeRate: 3600,
    vipLevel: 'thuong',
    items: [{ name: 'Lô 50tr+', qty: 100, unitPriceCny: 200, domesticShipCny: 0, weightKg: 0.5 }],
  });
  // 20,000 * 3600 = 72,000,000 -> 1.5% = 1,080,000
  assert.strictEqual(r3.summary.serviceTier.rate, 0.015);
  assert.strictEqual(r3.summary.serviceFeeVnd, 1_080_000);

  // Order >= 200M and < 300M: 1%
  const r4 = PE.calculateOrder({
    orderType: 'order',
    route: 'hn',
    exchangeRate: 3500,
    vipLevel: 'thuong',
    items: [{ name: 'Lô 210tr', qty: 100, unitPriceCny: 600, domesticShipCny: 0, weightKg: 0.5 }],
  });
  assert.strictEqual(r4.summary.serviceTier.rate, 0.01);
  assert.strictEqual(r4.summary.serviceFeeVnd, 2_100_000);

  // Order >= 300M: 0% FREE (must NOT apply 10,000 floor!)
  const r5 = PE.calculateOrder({
    orderType: 'order',
    route: 'hn',
    exchangeRate: 3500,
    vipLevel: 'thuong',
    items: [{ name: 'Lô 350tr', qty: 100, unitPriceCny: 1000, domesticShipCny: 0, weightKg: 0.5 }],
  });
  assert.strictEqual(r5.summary.serviceTier.rate, 0);
  assert.strictEqual(r5.summary.serviceFeeVnd, 0);
  assert.strictEqual(r5.summary.minServiceFeeApplied, false);
});

test('2. Volumetric weight (L*W*H/7000) & 0.5kg minimum rounding', () => {
  // 0.2kg actual, no dims -> rounded to 0.5kg -> HN Thường <20kg = 25,000 * 0.5 = 12,500
  const r1 = PE.calculateOrder({
    orderType: 'order',
    route: 'hn',
    exchangeRate: 3600,
    vipLevel: 'thuong',
    items: [{ name: 'Ốp lưng', qty: 1, unitPriceCny: 10, weightKg: 0.2 }],
  });
  assert.strictEqual(r1.summary.orderChargeableKg, 0.5);
  assert.strictEqual(r1.summary.orderMinWeightRounded, true);
  assert.strictEqual(r1.summary.shippingFeeVnd, 12_500);

  // Volumetric: 70 x 50 x 40 cm = 140,000 / 7,000 = 20 kg > actual 5 kg -> hits >=20kg tier (23,000/kg HN Thường)!
  const r2 = PE.calculateOrder({
    orderType: 'order',
    route: 'hn',
    exchangeRate: 3600,
    vipLevel: 'thuong',
    items: [
      {
        name: 'Gấu bông',
        qty: 10,
        unitPriceCny: 30,
        weightKg: 5,
        weightUnitMode: 'total',
        lengthCm: 70,
        widthCm: 50,
        heightCm: 40,
        dimUnitMode: 'total',
      },
    ],
  });
  assert.strictEqual(r2.summary.orderVolumetricKg, 20);
  assert.strictEqual(r2.summary.orderChargeableKg, 20);
  assert.strictEqual(r2.summary.orderVolumetricUsed, true);
  assert.strictEqual(r2.summary.effectiveRatePerKg, 23_000);
  assert.strictEqual(r2.summary.shippingFeeVnd, 460_000);
});

test('3. All Order weight tiers (HN & HCM) across all 7 VIP levels', () => {
  const cases = [
    // [route, vip, kg, expectedRate]
    ['hn', 'thuong', 10, 25000],
    ['hn', 'dong', 10, 24500],
    ['hn', 'bac', 10, 24500],
    ['hn', 'vang', 10, 24000],
    ['hn', 'bach_kim', 10, 24000],
    ['hn', 'kim_cuong', 10, 23500],
    ['hn', 'master', 10, 23500],
    ['hn', 'thuong', 20, 23000],
    ['hn', 'bac', 199.5, 22500],
    ['hn', 'vang', 200, 19000],
    ['hn', 'master', 500, 18500],
    ['hcm', 'thuong', 19.9, 32000],
    ['hcm', 'dong', 20, 29500],
    ['hcm', 'bach_kim', 200, 26000],
    ['hcm', 'kim_cuong', 499.9, 25500],
  ];
  for (const [route, vip, kg, expected] of cases) {
    const r = PE.calculateOrder({
      orderType: 'order',
      route,
      exchangeRate: 3600,
      vipLevel: vip,
      weightEntryMode: 'order_total',
      orderActualKg: kg,
      items: [{ name: 'Test', qty: 10, unitPriceCny: 50 }],
    });
    assert.strictEqual(
      r.summary.effectiveRatePerKg,
      expected,
      `Failed for ${route}/${vip}/${kg}kg`
    );
  }

  // > 500kg negotiable
  const neg = PE.calculateOrder({
    orderType: 'order',
    route: 'hn',
    exchangeRate: 3600,
    vipLevel: 'master',
    weightEntryMode: 'order_total',
    orderActualKg: 600,
    customNegotiatedRatePerKg: 17000,
    items: [{ name: 'Lô lớn', qty: 100, unitPriceCny: 50 }],
  });
  assert.strictEqual(neg.summary.isWeightNegotiable, true);
  assert.strictEqual(neg.summary.effectiveRatePerKg, 17000);
  assert.strictEqual(neg.summary.shippingFeeVnd, 600 * 17000);
});

test('4. VIP discounts on Service Fee, Inspection Fee & Deposit rate', () => {
  // Master VIP: 30% off service fee, 30% off inspection, 50% deposit
  // 50 items * 100 CNY * 3600 = 18,000,000 VND (2.5% tier)
  // Raw service fee = 450,000 -> -30% = 315,000
  // Inspection: 50 items (11-100 tier = 2,000/sp) -> -30% = 1,400/sp -> total 70,000
  // Deposit: 50% of 18,000,000 = 9,000,000
  const r = PE.calculateOrder({
    orderType: 'order',
    route: 'hn',
    exchangeRate: 3600,
    vipLevel: 'master',
    enableInspection: true,
    items: [{ name: 'Giày', qty: 50, unitPriceCny: 100, domesticShipCny: 30, weightKg: 0.8 }],
  });
  assert.strictEqual(r.summary.serviceFeeVnd, 315_000);
  assert.strictEqual(r.summary.effectiveInspectionRatePerUnit, 1_400);
  assert.strictEqual(r.summary.inspectionFeeVnd, 70_000);
  assert.strictEqual(r.summary.minDepositVnd, 9_000_000);
});

test('5. Inspection fee tiers across all quantity brackets', () => {
  const brackets = [
    [1, 5000],
    [2, 5000],
    [3, 3500],
    [10, 3500],
    [11, 2000],
    [100, 2000],
    [101, 1500],
    [500, 1500],
    [501, 1000],
  ];
  for (const [qty, rate] of brackets) {
    const r = PE.calculateOrder({
      orderType: 'order',
      route: 'hn',
      exchangeRate: 3600,
      vipLevel: 'thuong',
      enableInspection: true,
      items: [{ name: 'SP', qty, unitPriceCny: 10, weightKg: 0.1 }],
    });
    assert.strictEqual(r.summary.effectiveInspectionRatePerUnit, rate, `Qty ${qty}`);
    assert.strictEqual(r.summary.inspectionFeeVnd, qty * rate, `Total inspection qty ${qty}`);
  }
});

test('6. Wood crating (20 + 0.8/kg) & Shockproof (5 + 0.68/kg) in CNY', () => {
  // 10 kg total -> Wood = 20 + 9 * 0.8 = 27.2 CNY; Shock = 5 + 9 * 0.68 = 11.12 CNY
  const r = PE.calculateOrder({
    orderType: 'order',
    route: 'hn',
    exchangeRate: 3500,
    vipLevel: 'thuong',
    enableWoodCrating: true,
    enableShockproof: true,
    weightEntryMode: 'order_total',
    orderActualKg: 10,
    items: [{ name: 'Đồ gốm', qty: 10, unitPriceCny: 50 }],
  });
  approxEqual(r.summary.woodCratingFeeCny, 27.2, 0.0001);
  approxEqual(r.summary.shockproofFeeCny, 11.12, 0.0001);
  approxEqual(r.summary.woodCratingFeeVnd, 27.2 * 3500, 0.01);
  approxEqual(r.summary.shockproofFeeVnd, 11.12 * 3500, 0.01);

  // <= 1 kg -> first kg flat rate
  const rSmall = PE.calculateOrder({
    orderType: 'order',
    route: 'hn',
    exchangeRate: 3500,
    vipLevel: 'thuong',
    enableWoodCrating: true,
    enableShockproof: true,
    weightEntryMode: 'order_total',
    orderActualKg: 0.6,
    items: [{ name: 'Ly thủy tinh', qty: 2, unitPriceCny: 20 }],
  });
  assert.strictEqual(rSmall.summary.woodCratingFeeCny, 20);
  assert.strictEqual(rSmall.summary.shockproofFeeCny, 5);
});

test('7. Consignment mode (Ký gửi): no service/inspection/wood fees & exact rate table', () => {
  const cases = [
    ['hn', 5, 26000],
    ['hn', 10, 24000],
    ['hn', 199, 24000],
    ['hn', 200, 21000],
    ['hn', 500, 21000],
    ['hcm', 9.9, 32000],
    ['hcm', 10, 30000],
    ['hcm', 200, 27000],
  ];
  for (const [route, kg, expectedRate] of cases) {
    const r = PE.calculateOrder({
      orderType: 'consignment',
      route,
      exchangeRate: 3600,
      vipLevel: 'master', // ignored for consignment
      enableInspection: true, // must be forced off
      enableWoodCrating: true, // must be forced off
      enableShockproof: true, // must be forced off
      weightEntryMode: 'order_total',
      orderActualKg: kg,
      items: [{ name: 'Ký gửi', qty: 10, unitPriceCny: 100 }],
    });
    assert.strictEqual(r.summary.serviceFeeVnd, 0);
    assert.strictEqual(r.summary.inspectionFeeVnd, 0);
    assert.strictEqual(r.summary.totalPackagingFeeVnd, 0);
    assert.strictEqual(r.summary.minDepositVnd, 0);
    assert.strictEqual(r.summary.effectiveRatePerKg, expectedRate, `Consignment ${route}/${kg}`);
  }
});

test('8. Multi-item allocation exact sum conservation & per-unit landed cost', () => {
  const r = PE.calculateOrder({
    orderType: 'order',
    route: 'hcm',
    exchangeRate: 3600,
    vipLevel: 'vang',
    enableInspection: true,
    enableWoodCrating: true,
    enableShockproof: true,
    orderSharedDomesticShipCny: 25,
    items: [
      {
        name: 'Áo khoác',
        qty: 20,
        unitPriceCny: 60,
        domesticShipCny: 15,
        domesticShipMode: 'total',
        weightKg: 0.6,
        weightUnitMode: 'per_unit',
        sellingPriceVnd: 350000,
      },
      {
        name: 'Mũ lưỡi trai',
        qty: 40,
        unitPriceCny: 15,
        domesticShipCny: 10,
        domesticShipMode: 'total',
        weightKg: 0.25,
        weightUnitMode: 'per_unit',
        sellingPriceVnd: 120000,
      },
    ],
  });

  // Total weight = 20*0.6 + 40*0.25 = 12 + 10 = 22 kg -> HCM Vàng >=20kg -> 29,000/kg
  assert.strictEqual(r.summary.orderChargeableKg, 22);
  assert.strictEqual(r.summary.effectiveRatePerKg, 29000);

  // Sum of per-item total landed costs MUST equal totalOrderCostVnd
  const sumItems = r.items.reduce((s, it) => s + it.breakdownTotal.totalLandedVnd, 0);
  approxEqual(sumItems, r.summary.totalOrderCostVnd, 0.01, 'Conservation of total cost');

  // Verify unit cost * qty === total landed cost for each item
  r.items.forEach((it) => {
    approxEqual(
      it.landedCostPerUnitVnd * it.qty,
      it.breakdownTotal.totalLandedVnd,
      0.01,
      `Per-unit math for ${it.name}`
    );
    assert.ok(it.profitPerUnitVnd > 0, `Expected positive profit for ${it.name}`);
  });
});

test('9. Delay compensation thresholds (HN & HCM)', () => {
  const hn11 = PE.calcDelayCompensation('hn', 11, 1_000_000, 5_000_000);
  assert.strictEqual(hn11.compensationVnd, 100_000); // 10%
  const hn16 = PE.calcDelayCompensation('hn', 16, 1_000_000, 5_000_000);
  assert.strictEqual(hn16.compensationVnd, 300_000); // 30%
  const hn21 = PE.calcDelayCompensation('hn', 21, 1_000_000, 5_000_000);
  assert.strictEqual(hn21.compensationVnd, 500_000); // 50%
  const hn26 = PE.calcDelayCompensation('hn', 26, 1_000_000, 5_000_000);
  assert.strictEqual(hn26.compensationVnd, 1_000_000); // Free PVC
  const hn31 = PE.calcDelayCompensation('hn', 31, 1_000_000, 5_000_000);
  assert.strictEqual(hn31.compensationVnd, 5_000_000); // Full deposit refund

  const hcm15 = PE.calcDelayCompensation('hcm', 15, 1_000_000, 5_000_000);
  assert.strictEqual(hcm15.triggered, false); // "Quá 15 ngày"
  const hcm16 = PE.calcDelayCompensation('hcm', 16, 1_000_000, 5_000_000);
  assert.strictEqual(hcm16.compensationVnd, 100_000);
  const hcm36 = PE.calcDelayCompensation('hcm', 36, 1_000_000, 5_000_000);
  assert.strictEqual(hcm36.compensationVnd, 5_000_000);
});

console.log(`\nResult: ${passed} passed, ${failed} failed.\n`);
if (failed > 0) process.exit(1);
