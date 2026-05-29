import test from "node:test";
import assert from "node:assert/strict";
import {
  validateCustomerMaster,
  validateItemMaster,
  validateSupplierMaster,
} from "../src/services/validation.js";

test("item validation requires core fields", () => {
  const errors = validateItemMaster({});
  assert.ok(errors.includes("Item code is required."));
  assert.ok(errors.includes("Item name is required."));
  assert.ok(errors.includes("Category is required."));
  assert.ok(errors.includes("Unit is required."));
  assert.ok(errors.includes("Selling price is required."));
});

test("item validation blocks negative price and stock", () => {
  const errors = validateItemMaster({
    itemCode: "ITM-1",
    name: "Demo",
    category: "retail",
    unit: "pcs",
    sellingPrice: -1,
    purchasePrice: -2,
    currentStock: -1,
  });
  assert.ok(errors.includes("Prices cannot be negative."));
  assert.ok(errors.includes("Stock values cannot be negative."));
});

test("item validation blocks selling below purchase price unless authorized", () => {
  const input = {
    itemCode: "ITM-1",
    name: "Demo",
    category: "retail",
    unit: "pcs",
    sellingPrice: 5,
    purchasePrice: 10,
  };
  assert.ok(validateItemMaster(input).includes("Selling price cannot be less than purchase price."));
  assert.equal(validateItemMaster(input, { allowBelowCost: true }).length, 0);
});

test("supplier validation checks required code, email, mobile, and credit", () => {
  const errors = validateSupplierMaster({
    name: "Supplier",
    phone: "bad-phone",
    email: "bad-email",
    creditLimit: -1,
  });
  assert.ok(errors.includes("Supplier code is required."));
  assert.ok(errors.includes("Mobile number format is invalid."));
  assert.ok(errors.includes("Email format is invalid."));
  assert.ok(errors.includes("Credit limit cannot be negative."));
});

test("customer validation checks code, discount, email, and credit", () => {
  const errors = validateCustomerMaster({
    name: "Customer",
    email: "bad-email",
    creditLimit: -1,
    discountPercentage: 101,
  });
  assert.ok(errors.includes("Customer code is required."));
  assert.ok(errors.includes("Email format is invalid."));
  assert.ok(errors.includes("Credit limit cannot be negative."));
  assert.ok(errors.includes("Discount percentage must be between 0 and 100."));
});
