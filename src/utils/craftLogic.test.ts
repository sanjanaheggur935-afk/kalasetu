import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LOW_STOCK_THRESHOLD,
  calculateBulkQuoteTotals,
  calculateDeliveryFee,
  canCustomerCancelOrder,
  canCustomerRequestAfterSales,
  computeCraftSuitabilityFallback,
  formatINR,
  generateAccessionCode,
  getNextOrderStage,
  getStockAlertStatus,
  predictCraftPrice,
  validatePasswordStrength,
} from './craftLogic';

test('validatePasswordStrength enforces 8+ chars, upper, lower, digit', () => {
  assert.equal(validatePasswordStrength('short1A').valid, false);
  assert.equal(validatePasswordStrength('alllowercase1').valid, false);
  assert.equal(validatePasswordStrength('ALLUPPERCASE1').valid, false);
  assert.equal(validatePasswordStrength('NoDigitsHere').valid, false);
  assert.equal(validatePasswordStrength('KalaSetu2026').valid, true);
});

test('calculateDeliveryFee applies free shipping at or above 1000 INR', () => {
  assert.equal(calculateDeliveryFee(0), 0);
  assert.equal(calculateDeliveryFee(999), 100);
  assert.equal(calculateDeliveryFee(1000), 0);
  assert.equal(calculateDeliveryFee(4500), 0);
});

test('order cancellation and after-sales eligibility guards', () => {
  assert.equal(canCustomerCancelOrder('Order Placed'), true);
  assert.equal(canCustomerCancelOrder('Order Confirmed'), true);
  assert.equal(canCustomerCancelOrder('Artisan Preparing'), false);
  assert.equal(canCustomerCancelOrder('Delivered'), false);
  assert.equal(canCustomerRequestAfterSales('Delivered', false), true);
  assert.equal(canCustomerRequestAfterSales('Delivered', true), false);
  assert.equal(canCustomerRequestAfterSales('Shipped', false), false);
});

test('getNextOrderStage advances through all 7 stages and stops at Delivered', () => {
  assert.equal(getNextOrderStage('Order Placed'), 'Order Confirmed');
  assert.equal(getNextOrderStage('Out for Delivery'), 'Delivered');
  assert.equal(getNextOrderStage('Delivered'), null);
  assert.equal(getNextOrderStage('Cancelled'), null);
});

test('calculateBulkQuoteTotals computes accurate subtotal, total, and advance', () => {
  const res = calculateBulkQuoteTotals({
    quantity: 10,
    unitPrice: 1200,
    shippingFee: 800,
    advancePercent: 50,
  });
  assert.equal(res.subtotal, 12000);
  assert.equal(res.totalQuoted, 12800);
  assert.equal(res.advanceAmount, 6400);
});

test('generateAccessionCode and formatINR format predictably', () => {
  const code = generateAccessionCode('Rajasthan', 'Blue Vase', 4021);
  assert.equal(code, 'KS-RA-BLU-4021');
  assert.equal(formatINR(12500), '₹12,500');
});

test('computeCraftSuitabilityFallback ranks matching categories higher', () => {
  const recs = computeCraftSuitabilityFallback(
    {
      interests: ['Wooden Crafts'],
      spaceOrPurpose: 'Dining & Gifting',
      preferredMaterials: ['Lac', 'Wood'],
      budgetTier: '2000-10000',
      appreciationStyle: 'Tactile organic finishes',
    },
    []
  );
  assert.equal(recs.length, 5);
  assert.equal(recs[0].category, 'Wooden Crafts');
});

test('getStockAlertStatus triggers out at 0 and low alert at stock <= 5', () => {
  assert.equal(LOW_STOCK_THRESHOLD, 5);
  assert.equal(getStockAlertStatus(0), 'out');
  assert.equal(getStockAlertStatus(1), 'low');
  assert.equal(getStockAlertStatus(5), 'low');
  assert.equal(getStockAlertStatus(6), 'healthy');
});

test('predictCraftPrice calculates fair retail band within ₹2,000 default ceiling', () => {
  const std = predictCraftPrice({
    materialCost: 220,
    hoursSpent: 4,
    skillTier: 'Master',
    packagingAndFiringCost: 120,
    complexity: 'Standard',
    marginPercent: 20,
  });
  // Direct labor = 4 * 150 = 600; Base cost = 220 + 600 + 120 = 940; *1.20 = 1128 -> 1150
  assert.equal(std.directLaborValue, 600);
  assert.equal(std.baseProductionCost, 940);
  assert.equal(std.suggestedRetailPrice, 1150);
  assert.equal(std.wasCapped, false);
  assert.ok(std.suggestedRetailPrice <= 2000);
  assert.ok(std.recommendedMaxPrice <= 2000);
  assert.ok(std.wholesaleBulkUnitPrice <= std.suggestedRetailPrice);
  assert.equal(std.extraDirectEarnings, 575);

  const highInputsCapped = predictCraftPrice({
    materialCost: 1200,
    hoursSpent: 12,
    skillTier: 'Master',
    packagingAndFiringCost: 300,
    complexity: 'Heirloom',
    marginPercent: 25,
  });
  assert.equal(highInputsCapped.wasCapped, true);
  assert.equal(highInputsCapped.suggestedRetailPrice, 2000);
  assert.equal(highInputsCapped.recommendedMaxPrice, 2000);
});

