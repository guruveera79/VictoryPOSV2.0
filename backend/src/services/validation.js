export function isEmail(value) {
  return !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function isMobile(value) {
  return !value || /^[+()\-\s0-9]{7,20}$/.test(value);
}

function numberValue(value) {
  return Number(value ?? 0);
}

export function validateItemMaster(input, { allowBelowCost = false } = {}) {
  const errors = [];
  const itemCode = input.itemCode || input.sku;
  const sellingPrice = numberValue(input.sellingPrice ?? input.price);
  const purchasePrice = numberValue(input.purchasePrice);
  const openingStock = numberValue(input.openingStock ?? input.stockQuantity);
  const currentStock = numberValue(input.currentStock ?? input.stockQuantity);
  const reorderLevel = numberValue(input.reorderLevel);
  const wholesalePrice = numberValue(input.wholesalePrice);

  if (!itemCode) errors.push("Item code is required.");
  if (!input.name) errors.push("Item name is required.");
  if (!input.category) errors.push("Category is required.");
  if (!input.unit) errors.push("Unit is required.");
  if (input.sellingPrice === undefined && input.price === undefined) {
    errors.push("Selling price is required.");
  }
  if (sellingPrice < 0 || purchasePrice < 0 || wholesalePrice < 0) {
    errors.push("Prices cannot be negative.");
  }
  if (openingStock < 0 || currentStock < 0 || reorderLevel < 0) {
    errors.push("Stock values cannot be negative.");
  }
  if (!allowBelowCost && sellingPrice < purchasePrice) {
    errors.push("Selling price cannot be less than purchase price.");
  }

  return errors;
}

export function validateSupplierMaster(input) {
  const errors = [];

  if (!input.supplierCode) errors.push("Supplier code is required.");
  if (!input.name) errors.push("Supplier name is required.");
  if (!isMobile(input.phone)) errors.push("Mobile number format is invalid.");
  if (!isEmail(input.email)) errors.push("Email format is invalid.");
  if (numberValue(input.creditLimit) < 0) errors.push("Credit limit cannot be negative.");

  return errors;
}

export function validateCustomerMaster(input) {
  const errors = [];
  const discount = numberValue(input.discountPercentage);

  if (!input.customerCode) errors.push("Customer code is required.");
  if (!input.name) errors.push("Customer name is required.");
  if (!isMobile(input.phone)) errors.push("Mobile number format is invalid.");
  if (!isEmail(input.email)) errors.push("Email format is invalid.");
  if (numberValue(input.creditLimit) < 0) errors.push("Credit limit cannot be negative.");
  if (discount < 0 || discount > 100) {
    errors.push("Discount percentage must be between 0 and 100.");
  }

  return errors;
}
