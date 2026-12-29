(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PricingEngine = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /**
   * Bảng giá chuẩn hóa theo chính sách kho nhanhorder.com
   */
  const VIP_LEVELS = [
    {
      id: 'thuong',
      name: 'Thường',
      accumulation: '< 100 triệu',
      serviceDiscount: 0,
      inspectionDiscount: 0,
      depositRate: 0.8,
      weightColIndex: 0,
      weightGroupLabel: 'Cấp Thường',
    },
    {
      id: 'dong',
      name: 'Đồng',
      accumulation: '100 triệu – 500 triệu',
      serviceDiscount: 0.05,
      inspectionDiscount: 0.05,
      depositRate: 0.7,
      weightColIndex: 1,
      weightGroupLabel: 'Cấp Đồng – Bạc',
    },
    {
      id: 'bac',
      name: 'Bạc',
      accumulation: 'Trên 500 triệu – 1 tỷ',
      serviceDiscount: 0.1,
      inspectionDiscount: 0.1,
      depositRate: 0.65,
      weightColIndex: 1,
      weightGroupLabel: 'Cấp Đồng – Bạc',
    },
    {
      id: 'vang',
      name: 'Vàng',
      accumulation: 'Trên 1 tỷ – 2 tỷ',
      serviceDiscount: 0.15,
      inspectionDiscount: 0.15,
      depositRate: 0.6,
      weightColIndex: 2,
      weightGroupLabel: 'Cấp Vàng – Bạch Kim',
    },
    {
      id: 'bach_kim',
      name: 'Bạch Kim',
      accumulation: 'Trên 2 tỷ – 3.5 tỷ',
      serviceDiscount: 0.2,
      inspectionDiscount: 0.2,
      depositRate: 0.6,
      weightColIndex: 2,
      weightGroupLabel: 'Cấp Vàng – Bạch Kim',
    },
    {
      id: 'kim_cuong',
      name: 'Kim Cương',
      accumulation: 'Trên 3.5 tỷ – 5 tỷ',
      serviceDiscount: 0.25,
      inspectionDiscount: 0.25,
      depositRate: 0.55,
      weightColIndex: 3,
      weightGroupLabel: 'Cấp Kim Cương – Master',
    },
    {
      id: 'master',
      name: 'Master',
      accumulation: 'Trên 5 tỷ',
      serviceDiscount: 0.3,
      inspectionDiscount: 0.3,
      depositRate: 0.5,
      weightColIndex: 3,
      weightGroupLabel: 'Cấp Kim Cương – Master',
    },
  ];

  const SERVICE_FEE_TIERS = [
    { id: 'gte_300m', min: 300_000_000, max: Infinity, rate: 0, label: '≥ 300 triệu (Miễn phí)' },
    { id: '200m_300m', min: 200_000_000, max: 300_000_000, rate: 0.01, label: '≥ 200tr – dưới 300tr' },
    { id: '50m_200m', min: 50_000_000, max: 200_000_000, rate: 0.015, label: '≥ 50tr – dưới 200tr' },
    { id: '2m_50m', min: 2_000_000, max: 50_000_000, rate: 0.025, label: '≥ 2tr – dưới 50tr' },
    { id: '0_2m', min: 0, max: 2_000_000, rate: 0.03, label: '0 – dưới 2 triệu' },
  ];

  const MIN_SERVICE_FEE_VND = 10_000;
  const VOLUMETRIC_DIVISOR = 7000;
  const MIN_PACKAGE_WEIGHT_KG = 0.5;

  // Bảng giá vận chuyển quốc tế cho hàng Order (VND / kg)
  // Columns: [Thường, Đồng-Bạc, Vàng-Bạch Kim, Kim Cương-Master]
  const ORDER_WEIGHT_TIERS = {
    hn: [
      { id: 'gt_500', min: 500, max: Infinity, exclusiveMin: true, label: 'Trên 500kg', rates: [null, null, null, null], negotiable: true },
      { id: '200_500', min: 200, max: 500, exclusiveMin: false, label: '200 – 499kg (đến 500kg)', rates: [20_000, 19_500, 19_000, 18_500], negotiable: false },
      { id: '20_200', min: 20, max: 200, exclusiveMin: false, exclusiveMax: true, label: '20 – 199kg', rates: [23_000, 22_500, 22_000, 21_500], negotiable: false },
      { id: 'lt_20', min: 0, max: 20, exclusiveMin: false, exclusiveMax: true, label: 'Dưới 20kg', rates: [25_000, 24_500, 24_000, 23_500], negotiable: false },
    ],
    hcm: [
      { id: 'gt_500', min: 500, max: Infinity, exclusiveMin: true, label: 'Trên 500kg', rates: [null, null, null, null], negotiable: true },
      { id: '200_500', min: 200, max: 500, exclusiveMin: false, label: '200 – 499kg (đến 500kg)', rates: [27_000, 26_500, 26_000, 25_500], negotiable: false },
      { id: '20_200', min: 20, max: 200, exclusiveMin: false, exclusiveMax: true, label: '20 – 199kg', rates: [30_000, 29_500, 29_000, 28_500], negotiable: false },
      { id: 'lt_20', min: 0, max: 20, exclusiveMin: false, exclusiveMax: true, label: 'Dưới 20kg', rates: [32_000, 31_500, 31_000, 30_500], negotiable: false },
    ],
  };

  // Bảng giá hàng Ký gửi (Kho Bằng Tường -> VN, VND / kg)
  const CONSIGNMENT_WEIGHT_TIERS = [
    { id: 'gt_500', min: 500, max: Infinity, exclusiveMin: true, label: '> 500kg', hn: null, hcm: null, negotiable: true },
    { id: '200_500', min: 200, max: 500, exclusiveMin: false, label: '200 – 500kg', hn: 21_000, hcm: 27_000, negotiable: false },
    { id: '10_200', min: 10, max: 200, exclusiveMin: false, exclusiveMax: true, label: '10 – dưới 200kg', hn: 24_000, hcm: 30_000, negotiable: false },
    { id: 'lt_10', min: 0, max: 10, exclusiveMin: false, exclusiveMax: true, label: '< 10kg', hn: 26_000, hcm: 32_000, negotiable: false },
  ];

  // Bảng phí kiểm đếm (VND / sản phẩm)
  const INSPECTION_TIERS = [
    { id: '1_2', min: 1, max: 2, rate: 5_000, label: '1 – 2 sản phẩm' },
    { id: '3_10', min: 3, max: 10, rate: 3_500, label: '3 – 10 sản phẩm' },
    { id: '11_100', min: 11, max: 100, rate: 2_000, label: '11 – 100 sản phẩm' },
    { id: '101_500', min: 101, max: 500, rate: 1_500, label: '101 – 500 sản phẩm' },
    { id: 'gt_500', min: 501, max: Infinity, rate: 1_000, label: '> 500 sản phẩm' },
  ];

  // Bảng phí đóng gỗ & chống sốc (CNY / Tệ)
  const PACKAGING_RATES_CNY = {
    woodCrating: { firstKg: 20, nextKg: 0.8, label: 'Phí đóng kiện (đóng gỗ)' },
    shockproof: { firstKg: 5, nextKg: 0.68, label: 'Phí chống sốc' },
  };

  // Chính sách cam kết vận chuyển & bồi thường trễ hạn
  const DELIVERY_COMMITMENT = {
    hn: {
      routeName: 'Hà Nội',
      committedDaysText: '5 – 7 ngày (không tính T7, CN)',
      tiers: [
        { overDays: 30, type: 'refund_cancel', compensationRate: 1, label: 'Quá 30 ngày: Hoàn toàn bộ cọc & hủy đơn hàng' },
        { overDays: 25, type: 'free_pvc', compensationRate: 1, label: 'Quá 25 ngày: Miễn phí 100% cước vận chuyển' },
        { overDays: 20, type: 'discount_pvc', compensationRate: 0.5, label: 'Quá 20 ngày: Bồi thường 50% PVC' },
        { overDays: 15, type: 'discount_pvc', compensationRate: 0.3, label: 'Quá 15 ngày: Bồi thường 30% PVC' },
        { overDays: 10, type: 'discount_pvc', compensationRate: 0.1, label: 'Quá 10 ngày: Bồi thường 10% PVC' },
      ],
    },
    hcm: {
      routeName: 'Hồ Chí Minh',
      committedDaysText: '7 – 12 ngày (không tính T7, CN)',
      tiers: [
        { overDays: 35, type: 'refund_cancel', compensationRate: 1, label: 'Quá 35 ngày: Hoàn toàn bộ cọc & hủy đơn hàng' },
        { overDays: 30, type: 'free_pvc', compensationRate: 1, label: 'Quá 30 ngày: Miễn phí 100% cước vận chuyển' },
        { overDays: 25, type: 'discount_pvc', compensationRate: 0.5, label: 'Quá 25 ngày: Bồi thường 50% PVC' },
        { overDays: 20, type: 'discount_pvc', compensationRate: 0.3, label: 'Quá 20 ngày: Bồi thường 30% PVC' },
        { overDays: 15, type: 'discount_pvc', compensationRate: 0.1, label: 'Quá 15 ngày: Bồi thường 10% PVC' },
      ],
    },
  };

  function safeNum(val) {
    const n = Number(val);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  function getVipLevel(vipId) {
    return VIP_LEVELS.find((v) => v.id === vipId) || VIP_LEVELS[0];
  }

  function getServiceFeeTier(totalGoodsVnd) {
    if (totalGoodsVnd <= 0) {
      return { id: 'none', min: 0, max: 0, rate: 0, label: 'Chưa có tiền hàng' };
    }
    if (totalGoodsVnd >= 300_000_000) return SERVICE_FEE_TIERS[0];
    if (totalGoodsVnd >= 200_000_000) return SERVICE_FEE_TIERS[1];
    if (totalGoodsVnd >= 50_000_000) return SERVICE_FEE_TIERS[2];
    if (totalGoodsVnd >= 2_000_000) return SERVICE_FEE_TIERS[3];
    return SERVICE_FEE_TIERS[4];
  }

  function getInspectionTier(totalQty) {
    const q = Math.floor(safeNum(totalQty));
    if (q <= 0) return { id: 'none', min: 0, max: 0, rate: 0, label: '0 sản phẩm' };
    if (q <= 2) return INSPECTION_TIERS[0];
    if (q <= 10) return INSPECTION_TIERS[1];
    if (q <= 100) return INSPECTION_TIERS[2];
    if (q <= 500) return INSPECTION_TIERS[3];
    return INSPECTION_TIERS[4];
  }

  function getOrderWeightTier(route, chargeableKg, vipLevel) {
    const tiers = ORDER_WEIGHT_TIERS[route] || ORDER_WEIGHT_TIERS.hn;
    let tier;
    if (chargeableKg > 500) {
      tier = tiers[0];
    } else if (chargeableKg >= 200) {
      tier = tiers[1];
    } else if (chargeableKg >= 20) {
      tier = tiers[2];
    } else {
      tier = tiers[3];
    }
    const colIdx = vipLevel.weightColIndex;
    return {
      tier,
      ratePerKg: tier.negotiable ? null : tier.rates[colIdx],
      negotiable: tier.negotiable,
      colIndex: colIdx,
    };
  }

  function getConsignmentWeightTier(route, chargeableKg) {
    let tier;
    if (chargeableKg > 500) {
      tier = CONSIGNMENT_WEIGHT_TIERS[0];
    } else if (chargeableKg >= 200) {
      tier = CONSIGNMENT_WEIGHT_TIERS[1];
    } else if (chargeableKg >= 10) {
      tier = CONSIGNMENT_WEIGHT_TIERS[2];
    } else {
      tier = CONSIGNMENT_WEIGHT_TIERS[3];
    }
    const rate = route === 'hcm' ? tier.hcm : tier.hn;
    return {
      tier,
      ratePerKg: tier.negotiable ? null : rate,
      negotiable: tier.negotiable,
    };
  }

  function calcVolumetricKg(lengthCm, widthCm, heightCm) {
    const l = safeNum(lengthCm);
    const w = safeNum(widthCm);
    const h = safeNum(heightCm);
    if (l === 0 || w === 0 || h === 0) return 0;
    return (l * w * h) / VOLUMETRIC_DIVISOR;
  }

  function calcPackagingFeeCny(weightKg, firstKgRate, nextKgRate) {
    const w = safeNum(weightKg);
    if (w <= 0) return 0;
    if (w <= 1) return firstKgRate;
    return firstKgRate + (w - 1) * nextKgRate;
  }

  function calcDelayCompensation(route, transitDays, shippingFeeVnd, minDepositVnd) {
    const days = safeNum(transitDays);
    const policy = DELIVERY_COMMITMENT[route] || DELIVERY_COMMITMENT.hn;
    if (days <= 0) {
      return {
        routeName: policy.routeName,
        committedDaysText: policy.committedDaysText,
        triggered: false,
        tier: null,
        compensationVnd: 0,
        statusText: `Trong hạn cam kết (${policy.committedDaysText})`,
      };
    }

    for (const tier of policy.tiers) {
      if (days > tier.overDays) {
        const compensationVnd =
          tier.type === 'refund_cancel'
            ? minDepositVnd
            : shippingFeeVnd * tier.compensationRate;
        return {
          routeName: policy.routeName,
          committedDaysText: policy.committedDaysText,
          triggered: true,
          tier,
          compensationVnd,
          statusText: tier.label,
        };
      }
    }

    return {
      routeName: policy.routeName,
      committedDaysText: policy.committedDaysText,
      triggered: false,
      tier: null,
      compensationVnd: 0,
      statusText: `Chưa vượt ngưỡng bồi thường (cam kết ${policy.committedDaysText})`,
    };
  }

  /**
   * Tính toàn bộ chi phí đơn hàng và phân bổ chi tiết giá vốn về VN cho từng sản phẩm
   */
  function calculateOrder(input) {
    const orderType = input.orderType === 'consignment' ? 'consignment' : 'order';
    const route = input.route === 'hcm' ? 'hcm' : 'hn';
    const exchangeRate = safeNum(input.exchangeRate) || 3600;
    const vipLevel = getVipLevel(input.vipLevel);

    // Hàng ký gửi không áp dụng kiểm đếm & đóng gỗ theo chính sách kho
    const enableInspection = orderType === 'order' && Boolean(input.enableInspection);
    const enableWoodCrating = orderType === 'order' && Boolean(input.enableWoodCrating);
    const enableShockproof = orderType === 'order' && Boolean(input.enableShockproof);

    const weightEntryMode = input.weightEntryMode === 'order_total' ? 'order_total' : 'per_item';
    const packageMode = input.packageMode === 'separate' ? 'separate' : 'consolidated';
    const orderWeightAllocationBasis =
      input.orderWeightAllocationBasis === 'value' ? 'value' : 'quantity';
    const orderSharedDomesticShipCny = safeNum(input.orderSharedDomesticShipCny);
    const customNegotiatedRatePerKg = safeNum(input.customNegotiatedRatePerKg);

    const rawItems = Array.isArray(input.items) ? input.items : [];

    // 1. Pre-process each item's base quantities, goods value, direct domestic ship, and raw weights
    const processedItems = rawItems.map((item, idx) => {
      const qty = Math.floor(safeNum(item.qty));
      const unitPriceCny = safeNum(item.unitPriceCny);
      const goodsCny = qty * unitPriceCny;
      const goodsVnd = goodsCny * exchangeRate;

      const domesticShipMode = item.domesticShipMode === 'per_unit' ? 'per_unit' : 'total';
      const domesticShipInputCny = safeNum(item.domesticShipCny);
      const directDomesticShipCny =
        qty > 0
          ? domesticShipMode === 'per_unit'
            ? domesticShipInputCny * qty
            : domesticShipInputCny
          : 0;

      const weightUnitMode = item.weightUnitMode === 'total' ? 'total' : 'per_unit';
      const weightInputKg = safeNum(item.weightKg);
      const actualWeightKg =
        qty > 0
          ? weightUnitMode === 'per_unit'
            ? weightInputKg * qty
            : weightInputKg
          : 0;

      const dimUnitMode = item.dimUnitMode === 'per_unit' ? 'per_unit' : 'total';
      const singleVolKg = calcVolumetricKg(item.lengthCm, item.widthCm, item.heightCm);
      const volumetricWeightKg =
        qty > 0
          ? dimUnitMode === 'per_unit'
            ? singleVolKg * qty
            : singleVolKg
          : 0;

      const rawChargeableKg = Math.max(actualWeightKg, volumetricWeightKg);
      const isVolumetricUsed = volumetricWeightKg > actualWeightKg && volumetricWeightKg > 0;

      return {
        id: item.id || `item-${idx + 1}`,
        name: (item.name || '').trim() || `Sản phẩm #${idx + 1}`,
        qty,
        unitPriceCny,
        goodsCny,
        goodsVnd,
        domesticShipMode,
        domesticShipInputCny,
        directDomesticShipCny,
        weightUnitMode,
        weightInputKg,
        actualWeightKg,
        dimUnitMode,
        volumetricWeightKg,
        rawChargeableKg,
        isVolumetricUsed,
        sellingPriceVnd: safeNum(item.sellingPriceVnd),
      };
    });

    const totalQty = processedItems.reduce((sum, it) => sum + it.qty, 0);
    const totalGoodsCny = processedItems.reduce((sum, it) => sum + it.goodsCny, 0);
    const totalGoodsVnd = totalGoodsCny * exchangeRate;
    const totalDirectDomesticShipCny = processedItems.reduce(
      (sum, it) => sum + it.directDomesticShipCny,
      0
    );
    const totalDomesticShipCny = totalDirectDomesticShipCny + orderSharedDomesticShipCny;
    const totalDomesticShipVnd = totalDomesticShipCny * exchangeRate;

    // 2. Service Fee (Phí mua hàng - Mục 1 + CK VIP Mục 3)
    const serviceTier = getServiceFeeTier(totalGoodsVnd);
    let rawServiceFeeVnd = 0;
    let vipServiceDiscountVnd = 0;
    let serviceFeeVnd = 0;
    let minServiceFeeApplied = false;

    if (orderType === 'order' && totalGoodsVnd > 0 && serviceTier.rate > 0) {
      rawServiceFeeVnd = totalGoodsVnd * serviceTier.rate;
      vipServiceDiscountVnd = rawServiceFeeVnd * vipLevel.serviceDiscount;
      const afterDiscount = rawServiceFeeVnd - vipServiceDiscountVnd;
      if (afterDiscount < MIN_SERVICE_FEE_VND) {
        serviceFeeVnd = MIN_SERVICE_FEE_VND;
        minServiceFeeApplied = true;
      } else {
        serviceFeeVnd = afterDiscount;
      }
    }

    // 3. Chargeable Weight (Mục 2)
    let orderActualKg = 0;
    let orderVolumetricKg = 0;
    let orderRawChargeableKg = 0;
    let orderChargeableKg = 0;
    let orderMinWeightRounded = false;
    let orderVolumetricUsed = false;

    const itemChargeableKgs = processedItems.map(() => 0);
    const itemMinWeightRoundedFlags = processedItems.map(() => false);

    if (weightEntryMode === 'order_total') {
      orderActualKg = safeNum(input.orderActualKg);
      orderVolumetricKg = calcVolumetricKg(
        input.orderLengthCm,
        input.orderWidthCm,
        input.orderHeightCm
      );
      orderRawChargeableKg = Math.max(orderActualKg, orderVolumetricKg);
      orderVolumetricUsed = orderVolumetricKg > orderActualKg && orderVolumetricKg > 0;
      if (orderRawChargeableKg > 0 && orderRawChargeableKg < MIN_PACKAGE_WEIGHT_KG) {
        orderChargeableKg = MIN_PACKAGE_WEIGHT_KG;
        orderMinWeightRounded = true;
      } else {
        orderChargeableKg = orderRawChargeableKg;
      }

      // Distribute orderChargeableKg across active items by selected basis
      processedItems.forEach((it, idx) => {
        if (it.qty <= 0 || orderChargeableKg <= 0) {
          itemChargeableKgs[idx] = 0;
          return;
        }
        let share = 0;
        if (orderWeightAllocationBasis === 'value' && totalGoodsVnd > 0) {
          share = it.goodsVnd / totalGoodsVnd;
        } else if (totalQty > 0) {
          share = it.qty / totalQty;
        }
        itemChargeableKgs[idx] = orderChargeableKg * share;
      });
    } else {
      // per_item mode
      orderActualKg = processedItems.reduce((s, it) => s + it.actualWeightKg, 0);
      orderVolumetricKg = processedItems.reduce((s, it) => s + it.volumetricWeightKg, 0);

      if (packageMode === 'separate') {
        processedItems.forEach((it, idx) => {
          if (it.rawChargeableKg > 0) {
            if (it.rawChargeableKg < MIN_PACKAGE_WEIGHT_KG) {
              itemChargeableKgs[idx] = MIN_PACKAGE_WEIGHT_KG;
              itemMinWeightRoundedFlags[idx] = true;
            } else {
              itemChargeableKgs[idx] = it.rawChargeableKg;
            }
          } else {
            itemChargeableKgs[idx] = 0;
          }
        });
        orderRawChargeableKg = processedItems.reduce((s, it) => s + it.rawChargeableKg, 0);
        orderChargeableKg = itemChargeableKgs.reduce((s, w) => s + w, 0);
        orderMinWeightRounded = itemMinWeightRoundedFlags.some(Boolean);
        orderVolumetricUsed = processedItems.some((it) => it.isVolumetricUsed);
      } else {
        // consolidated into 1 shipment
        orderRawChargeableKg = processedItems.reduce((s, it) => s + it.rawChargeableKg, 0);
        orderVolumetricUsed = processedItems.some((it) => it.isVolumetricUsed);
        if (orderRawChargeableKg > 0 && orderRawChargeableKg < MIN_PACKAGE_WEIGHT_KG) {
          orderChargeableKg = MIN_PACKAGE_WEIGHT_KG;
          orderMinWeightRounded = true;
        } else {
          orderChargeableKg = orderRawChargeableKg;
        }

        processedItems.forEach((it, idx) => {
          if (orderRawChargeableKg > 0) {
            itemChargeableKgs[idx] =
              orderChargeableKg * (it.rawChargeableKg / orderRawChargeableKg);
          } else {
            itemChargeableKgs[idx] = 0;
          }
        });
      }
    }

    // 4. Shipping Fee Rate (Mục 2 hoặc Mục 6)
    const weightTierResult =
      orderType === 'order'
        ? getOrderWeightTier(route, orderChargeableKg, vipLevel)
        : getConsignmentWeightTier(route, orderChargeableKg);

    const isWeightNegotiable = weightTierResult.negotiable;
    const defaultNegotiableRate =
      orderType === 'order'
        ? route === 'hcm'
          ? 25_000
          : 18_000
        : route === 'hcm'
          ? 25_000
          : 19_000;

    const effectiveRatePerKg = isWeightNegotiable
      ? customNegotiatedRatePerKg > 0
        ? customNegotiatedRatePerKg
        : defaultNegotiableRate
      : weightTierResult.ratePerKg;

    const shippingFeeVnd = orderChargeableKg * effectiveRatePerKg;

    // 5. Inspection Fee (Mục 4 + CK VIP Mục 3)
    const inspectionTier = getInspectionTier(totalQty);
    let rawInspectionFeeVnd = 0;
    let vipInspectionDiscountVnd = 0;
    let inspectionFeeVnd = 0;
    let effectiveInspectionRatePerUnit = 0;

    if (enableInspection && totalQty > 0) {
      rawInspectionFeeVnd = totalQty * inspectionTier.rate;
      vipInspectionDiscountVnd = rawInspectionFeeVnd * vipLevel.inspectionDiscount;
      inspectionFeeVnd = rawInspectionFeeVnd - vipInspectionDiscountVnd;
      effectiveInspectionRatePerUnit = inspectionTier.rate * (1 - vipLevel.inspectionDiscount);
    }

    // 6. Wood Crating & Shockproof Fee (Mục 5)
    let woodCratingFeeCny = 0;
    let shockproofFeeCny = 0;
    const itemWoodCratingCny = processedItems.map(() => 0);
    const itemShockproofCny = processedItems.map(() => 0);

    if (orderType === 'order' && orderChargeableKg > 0) {
      if (weightEntryMode === 'per_item' && packageMode === 'separate') {
        processedItems.forEach((_, idx) => {
          const w = itemChargeableKgs[idx];
          if (w > 0) {
            if (enableWoodCrating) {
              itemWoodCratingCny[idx] = calcPackagingFeeCny(
                w,
                PACKAGING_RATES_CNY.woodCrating.firstKg,
                PACKAGING_RATES_CNY.woodCrating.nextKg
              );
            }
            if (enableShockproof) {
              itemShockproofCny[idx] = calcPackagingFeeCny(
                w,
                PACKAGING_RATES_CNY.shockproof.firstKg,
                PACKAGING_RATES_CNY.shockproof.nextKg
              );
            }
          }
        });
        woodCratingFeeCny = itemWoodCratingCny.reduce((s, v) => s + v, 0);
        shockproofFeeCny = itemShockproofCny.reduce((s, v) => s + v, 0);
      } else {
        if (enableWoodCrating) {
          woodCratingFeeCny = calcPackagingFeeCny(
            orderChargeableKg,
            PACKAGING_RATES_CNY.woodCrating.firstKg,
            PACKAGING_RATES_CNY.woodCrating.nextKg
          );
        }
        if (enableShockproof) {
          shockproofFeeCny = calcPackagingFeeCny(
            orderChargeableKg,
            PACKAGING_RATES_CNY.shockproof.firstKg,
            PACKAGING_RATES_CNY.shockproof.nextKg
          );
        }
        processedItems.forEach((_, idx) => {
          const share = orderChargeableKg > 0 ? itemChargeableKgs[idx] / orderChargeableKg : 0;
          itemWoodCratingCny[idx] = woodCratingFeeCny * share;
          itemShockproofCny[idx] = shockproofFeeCny * share;
        });
      }
    }

    const woodCratingFeeVnd = woodCratingFeeCny * exchangeRate;
    const shockproofFeeVnd = shockproofFeeCny * exchangeRate;
    const totalPackagingFeeVnd = woodCratingFeeVnd + shockproofFeeVnd;

    // 7. Totals & Deposit
    const totalOrderCostVnd =
      totalGoodsVnd +
      totalDomesticShipVnd +
      serviceFeeVnd +
      shippingFeeVnd +
      inspectionFeeVnd +
      totalPackagingFeeVnd;

    const totalExtraFeesVnd = totalOrderCostVnd - totalGoodsVnd;
    const minDepositVnd = orderType === 'order' ? totalGoodsVnd * vipLevel.depositRate : 0;
    const remainingPaymentVnd = Math.max(0, totalOrderCostVnd - minDepositVnd);

    // 8. Per-Item Allocation & Landed Cost Per Unit ("giá nhập từng con sản phẩm")
    const itemsResult = processedItems.map((it, idx) => {
      const valueShare =
        totalGoodsVnd > 0
          ? it.goodsVnd / totalGoodsVnd
          : totalQty > 0
            ? it.qty / totalQty
            : 0;
      const weightShare =
        orderChargeableKg > 0 ? itemChargeableKgs[idx] / orderChargeableKg : 0;

      const sharedDomesticShipCny = orderSharedDomesticShipCny * valueShare;
      const itemTotalDomesticShipCny = it.directDomesticShipCny + sharedDomesticShipCny;
      const itemDomesticShipVnd = itemTotalDomesticShipCny * exchangeRate;

      const itemServiceFeeVnd = serviceFeeVnd * valueShare;
      const itemShippingFeeVnd = shippingFeeVnd * weightShare;
      const itemInspectionFeeVnd = enableInspection ? it.qty * effectiveInspectionRatePerUnit : 0;
      const itemWoodVnd = itemWoodCratingCny[idx] * exchangeRate;
      const itemShockVnd = itemShockproofCny[idx] * exchangeRate;
      const itemPackagingVnd = itemWoodVnd + itemShockVnd;

      const itemTotalLandedVnd =
        it.goodsVnd +
        itemDomesticShipVnd +
        itemServiceFeeVnd +
        itemShippingFeeVnd +
        itemInspectionFeeVnd +
        itemPackagingVnd;

      const q = it.qty;
      const goodsPerUnitVnd = q > 0 ? it.goodsVnd / q : 0;
      const domesticShipPerUnitVnd = q > 0 ? itemDomesticShipVnd / q : 0;
      const serviceFeePerUnitVnd = q > 0 ? itemServiceFeeVnd / q : 0;
      const shippingFeePerUnitVnd = q > 0 ? itemShippingFeeVnd / q : 0;
      const inspectionPerUnitVnd = q > 0 ? itemInspectionFeeVnd / q : 0;
      const packagingPerUnitVnd = q > 0 ? itemPackagingVnd / q : 0;
      const landedCostPerUnitVnd = q > 0 ? itemTotalLandedVnd / q : 0;

      const extraCostPerUnitVnd = landedCostPerUnitVnd - goodsPerUnitVnd;
      const landedMultiplier = goodsPerUnitVnd > 0 ? landedCostPerUnitVnd / goodsPerUnitVnd : 0;
      const extraCostPct = goodsPerUnitVnd > 0 ? (extraCostPerUnitVnd / goodsPerUnitVnd) * 100 : 0;

      const hasSellingPrice = it.sellingPriceVnd > 0 && q > 0;
      const profitPerUnitVnd = hasSellingPrice ? it.sellingPriceVnd - landedCostPerUnitVnd : 0;
      const totalProfitVnd = hasSellingPrice ? profitPerUnitVnd * q : 0;
      const profitMarginPct = hasSellingPrice ? (profitPerUnitVnd / it.sellingPriceVnd) * 100 : 0;
      const roiPct =
        hasSellingPrice && landedCostPerUnitVnd > 0
          ? (profitPerUnitVnd / landedCostPerUnitVnd) * 100
          : 0;

      return {
        ...it,
        allocatedChargeableKg: itemChargeableKgs[idx],
        minWeightRounded: itemMinWeightRoundedFlags[idx],
        sharedDomesticShipCny,
        itemTotalDomesticShipCny,
        breakdownTotal: {
          goodsVnd: it.goodsVnd,
          domesticShipVnd: itemDomesticShipVnd,
          serviceFeeVnd: itemServiceFeeVnd,
          shippingFeeVnd: itemShippingFeeVnd,
          inspectionFeeVnd: itemInspectionFeeVnd,
          woodCratingFeeVnd: itemWoodVnd,
          shockproofFeeVnd: itemShockVnd,
          packagingFeeVnd: itemPackagingVnd,
          totalLandedVnd: itemTotalLandedVnd,
        },
        breakdownPerUnit: {
          goodsVnd: goodsPerUnitVnd,
          domesticShipVnd: domesticShipPerUnitVnd,
          serviceFeeVnd: serviceFeePerUnitVnd,
          shippingFeeVnd: shippingFeePerUnitVnd,
          inspectionFeeVnd: inspectionPerUnitVnd,
          packagingFeeVnd: packagingPerUnitVnd,
          landedCostVnd: landedCostPerUnitVnd,
          extraCostVnd: extraCostPerUnitVnd,
        },
        landedCostPerUnitVnd,
        landedMultiplier,
        extraCostPct,
        hasSellingPrice,
        profitPerUnitVnd,
        totalProfitVnd,
        profitMarginPct,
        roiPct,
      };
    });

    // 9. Delay Compensation Simulation
    const delayCompensation = calcDelayCompensation(
      route,
      input.transitDays,
      shippingFeeVnd,
      minDepositVnd
    );

    // 10. Smart Optimization Hints
    const hints = [];
    if (orderChargeableKg > 0) {
      if (orderType === 'order') {
        if (orderChargeableKg >= 15 && orderChargeableKg < 20) {
          const needKg = +(20 - orderChargeableKg).toFixed(2);
          hints.push({
            type: 'weight',
            title: `Gần mốc giảm cước ≥ 20kg`,
            detail: `Chỉ cần thêm ${needKg} kg là đơn giá giảm ngay 2.000đ/kg (tiết kiệm ~40.000đ trên 20kg).`,
          });
        } else if (orderChargeableKg >= 180 && orderChargeableKg < 200) {
          const needKg = +(200 - orderChargeableKg).toFixed(2);
          hints.push({
            type: 'weight',
            title: `Gần mốc giảm cước ≥ 200kg`,
            detail: `Chỉ cần thêm ${needKg} kg là đơn giá giảm ngay 3.000đ/kg (tiết kiệm ~600.000đ trên 200kg).`,
          });
        }
      } else {
        if (orderChargeableKg >= 7.5 && orderChargeableKg < 10) {
          const needKg = +(10 - orderChargeableKg).toFixed(2);
          hints.push({
            type: 'weight',
            title: `Gần mốc ký gửi ≥ 10kg`,
            detail: `Thêm ${needKg} kg sẽ giảm cước từ ${route === 'hcm' ? '32.000' : '26.000'}đ xuống ${route === 'hcm' ? '30.000' : '24.000'}đ/kg.`,
          });
        } else if (orderChargeableKg >= 180 && orderChargeableKg < 200) {
          const needKg = +(200 - orderChargeableKg).toFixed(2);
          hints.push({
            type: 'weight',
            title: `Gần mốc ký gửi ≥ 200kg`,
            detail: `Thêm ${needKg} kg sẽ giảm cước ngay 3.000đ/kg.`,
          });
        }
      }
    }

    if (orderType === 'order' && totalGoodsVnd > 0) {
      if (totalGoodsVnd >= 1_700_000 && totalGoodsVnd < 2_000_000) {
        hints.push({
          type: 'service',
          title: 'Gần mốc giảm phí mua hàng ≥ 2 triệu',
          detail: `Thiếu ${Math.round(2_000_000 - totalGoodsVnd).toLocaleString('vi-VN')}đ để giảm phí dịch vụ từ 3% xuống 2.5%.`,
        });
      } else if (totalGoodsVnd >= 45_000_000 && totalGoodsVnd < 50_000_000) {
        hints.push({
          type: 'service',
          title: 'Gần mốc giảm phí mua hàng ≥ 50 triệu',
          detail: `Thiếu ${Math.round(50_000_000 - totalGoodsVnd).toLocaleString('vi-VN')}đ để giảm phí dịch vụ từ 2.5% xuống 1.5%.`,
        });
      } else if (totalGoodsVnd >= 185_000_000 && totalGoodsVnd < 200_000_000) {
        hints.push({
          type: 'service',
          title: 'Gần mốc giảm phí mua hàng ≥ 200 triệu',
          detail: `Thiếu ${Math.round(200_000_000 - totalGoodsVnd).toLocaleString('vi-VN')}đ để giảm phí dịch vụ từ 1.5% xuống 1%.`,
        });
      } else if (totalGoodsVnd >= 280_000_000 && totalGoodsVnd < 300_000_000) {
        hints.push({
          type: 'service',
          title: 'Gần mốc MIỄN PHÍ mua hàng ≥ 300 triệu',
          detail: `Thiếu ${Math.round(300_000_000 - totalGoodsVnd).toLocaleString('vi-VN')}đ để được 0% phí mua hàng!`,
        });
      }
    }

    if (orderVolumetricUsed) {
      if (weightEntryMode === 'order_total') {
        hints.push({
          type: 'volumetric',
          title: 'Đang tính theo cân nặng quy đổi (D×R×C / 7.000)',
          detail: `Cân quy đổi (${orderVolumetricKg.toFixed(2)} kg) lớn hơn cân nặng thực (${orderActualKg.toFixed(2)} kg). Cân nhắc tối ưu đóng gói để giảm thể tích.`,
        });
      } else {
        const volItems = processedItems.filter((it) => it.isVolumetricUsed);
        const extraKg = Math.max(0, orderRawChargeableKg - orderActualKg);
        hints.push({
          type: 'volumetric',
          title: `Có ${volItems.length} SP tính theo cân quy đổi (D×R×C / 7.000)`,
          detail: `Tổng cân tính cước (${orderChargeableKg.toFixed(2)} kg) tăng thêm +${extraKg.toFixed(2)} kg so với tổng cân nặng thực (${orderActualKg.toFixed(2)} kg).`,
        });
      }
    }

    if (orderType === 'order' && route === 'hcm' && orderChargeableKg >= 20) {
      hints.push({
        type: 'info',
        title: 'Đủ điều kiện giao tận nhà HCM',
        detail: 'Đơn hàng tuyến Hồ Chí Minh từ 20kg trở lên áp dụng bảng giá giao hàng tận nhà.',
      });
    }

    // 11. Quick comparison Order vs Consignment (for reference)
    let alternativeComparison = null;
    if (totalGoodsVnd > 0 && orderChargeableKg > 0) {
      if (orderType === 'order') {
        const consTier = getConsignmentWeightTier(route, orderChargeableKg);
        const consRate = consTier.negotiable ? effectiveRatePerKg : consTier.ratePerKg;
        const consTotal = totalGoodsVnd + totalDomesticShipVnd + orderChargeableKg * consRate;
        alternativeComparison = {
          altLabel: 'Ký gửi (không kiểm đếm, không đóng gỗ)',
          altTotalVnd: consTotal,
          diffVnd: consTotal - totalOrderCostVnd,
        };
      } else {
        const ordServiceTier = getServiceFeeTier(totalGoodsVnd);
        let ordService = 0;
        if (ordServiceTier.rate > 0) {
          ordService = Math.max(
            MIN_SERVICE_FEE_VND,
            totalGoodsVnd * ordServiceTier.rate * (1 - vipLevel.serviceDiscount)
          );
        }
        const ordWeightTier = getOrderWeightTier(route, orderChargeableKg, vipLevel);
        const ordRate = ordWeightTier.negotiable ? effectiveRatePerKg : ordWeightTier.ratePerKg;
        const ordTotal =
          totalGoodsVnd + totalDomesticShipVnd + ordService + orderChargeableKg * ordRate;
        alternativeComparison = {
          altLabel: `Order qua kho (cấp ${vipLevel.name}, chưa gồm kiểm đếm/đóng gỗ)`,
          altTotalVnd: ordTotal,
          diffVnd: ordTotal - totalOrderCostVnd,
        };
      }
    }

    // Total projected revenue/profit if user filled selling prices
    const totalProjectedRevenueVnd = itemsResult.reduce(
      (s, it) => s + (it.hasSellingPrice ? it.sellingPriceVnd * it.qty : 0),
      0
    );
    const totalProjectedProfitVnd = itemsResult.reduce(
      (s, it) => s + (it.hasSellingPrice ? it.totalProfitVnd : 0),
      0
    );
    const hasAnySellingPrice = itemsResult.some((it) => it.hasSellingPrice);

    return {
      config: {
        orderType,
        route,
        exchangeRate,
        vipLevel,
        enableInspection,
        enableWoodCrating,
        enableShockproof,
        weightEntryMode,
        packageMode,
        orderWeightAllocationBasis,
      },
      summary: {
        totalQty,
        totalGoodsCny,
        totalGoodsVnd,
        totalDirectDomesticShipCny,
        orderSharedDomesticShipCny,
        totalDomesticShipCny,
        totalDomesticShipVnd,
        serviceTier,
        rawServiceFeeVnd,
        vipServiceDiscountVnd,
        serviceFeeVnd,
        minServiceFeeApplied,
        orderActualKg,
        orderVolumetricKg,
        orderRawChargeableKg,
        orderChargeableKg,
        orderMinWeightRounded,
        orderVolumetricUsed,
        weightTier: weightTierResult.tier,
        isWeightNegotiable,
        effectiveRatePerKg,
        shippingFeeVnd,
        inspectionTier,
        rawInspectionFeeVnd,
        vipInspectionDiscountVnd,
        inspectionFeeVnd,
        effectiveInspectionRatePerUnit,
        woodCratingFeeCny,
        woodCratingFeeVnd,
        shockproofFeeCny,
        shockproofFeeVnd,
        totalPackagingFeeVnd,
        totalExtraFeesVnd,
        totalOrderCostVnd,
        totalOrderCostCny: exchangeRate > 0 ? totalOrderCostVnd / exchangeRate : 0,
        avgLandedCostPerUnitVnd: totalQty > 0 ? totalOrderCostVnd / totalQty : 0,
        overallMultiplier: totalGoodsVnd > 0 ? totalOrderCostVnd / totalGoodsVnd : 0,
        minDepositVnd,
        remainingPaymentVnd,
        hasAnySellingPrice,
        totalProjectedRevenueVnd,
        totalProjectedProfitVnd,
      },
      items: itemsResult,
      delayCompensation,
      hints,
      alternativeComparison,
    };
  }

  return {
    VIP_LEVELS,
    SERVICE_FEE_TIERS,
    MIN_SERVICE_FEE_VND,
    VOLUMETRIC_DIVISOR,
    MIN_PACKAGE_WEIGHT_KG,
    ORDER_WEIGHT_TIERS,
    CONSIGNMENT_WEIGHT_TIERS,
    INSPECTION_TIERS,
    PACKAGING_RATES_CNY,
    DELIVERY_COMMITMENT,
    calculateOrder,
    calcVolumetricKg,
    calcPackagingFeeCny,
    calcDelayCompensation,
    getVipLevel,
    getServiceFeeTier,
    getInspectionTier,
    getOrderWeightTier,
    getConsignmentWeightTier,
  };
});
