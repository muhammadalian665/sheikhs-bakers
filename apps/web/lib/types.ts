export type Role =
  | "CUSTOMER"
  | "BRANCH_STAFF"
  | "BRANCH_MANAGER"
  | "ADMIN"
  | "SUPER_DEV";

export type OrderStatus =
  | "PLACED"
  | "PREPARING"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "READY_FOR_PICKUP"
  | "COLLECTED"
  | "CANCELLED";

export type Fulfilment = "DELIVERY" | "PICKUP";

export interface SessionUser {
  id: number;
  name: string;
  role: Role;
  branchId: number | null;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  sortOrder: number;
  isActive: boolean;
}

export interface ProductVariant {
  id: number;
  label: string;
  pricePaisa: number;
  available: boolean;
}

export interface Product {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  isMadeToOrder: boolean;
  leadTimeMinutes: number;
  category: { id: number; name: string; slug: string };
  fromPricePaisa: number;
  available: boolean;
  variants: ProductVariant[];
}

export interface DeliveryZone {
  id: number;
  name: string;
  feePaisa: number;
  minOrderPaisa: number;
  estMinutes: number;
}

export interface Branch {
  id: number;
  name: string;
  address: string;
  phone: string | null;
  opensAt: string | null;
  closesAt: string | null;
  deliveryZones: DeliveryZone[];
}

export interface CartItem {
  variantId: number;
  productId: number;
  name: string;
  slug: string;
  imageUrl: string | null;
  categoryName: string;
  label: string;
  isMadeToOrder: boolean;
  leadTimeMinutes: number;
  quantity: number;
  unitPricePaisa: number;
  lineTotalPaisa: number;
  available: boolean;
  unavailableReason: string | null;
}

export interface Cart {
  id: number;
  branch: { id: number; name: string } | null;
  items: CartItem[];
  itemCount: number;
  subtotalPaisa: number;
  hasUnavailableItems: boolean;
}

export interface Address {
  id: number;
  label: string;
  line1: string;
  area: string;
  city: string;
  isDefault: boolean;
}

export interface OrderItem {
  id: number;
  nameSnapshot: string;
  variantLabel: string;
  unitPricePaisa: number;
  qty: number;
  lineTotalPaisa: number;
  isMadeToOrder: boolean;
}

export interface StatusChange {
  id: number;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  note: string | null;
  changedAt: string;
}

export interface Order {
  id: number;
  orderNo: string;
  branchId: number;
  status: OrderStatus;
  fulfilment: Fulfilment;
  paymentMethod: "COD";
  paymentStatus: "PENDING" | "PAID";
  subtotalPaisa: number;
  deliveryFeePaisa: number;
  totalPaisa: number;
  customerName: string;
  customerPhone: string | null;
  addressSnapshot: { label: string; line1: string; area: string; city: string } | null;
  scheduledFor: string | null;
  notes: string | null;
  cancelledReason: string | null;
  createdAt: string;
  branch: { id: number; name: string; phone?: string | null; address?: string };
  deliveryZone?: { id: number; name: string; estMinutes: number } | null;
  items: OrderItem[];
  statusHistory?: StatusChange[];
}

export interface OrderSummary {
  id: number;
  orderNo: string;
  status: OrderStatus;
  fulfilment: Fulfilment;
  totalPaisa: number;
  scheduledFor: string | null;
  createdAt: string;
  branch: { id: number; name: string };
  _count: { items: number };
}

export interface BranchStockRow {
  branchId: number;
  variantId: number;
  productId: number;
  productName: string;
  categoryName: string;
  label: string;
  isMadeToOrder: boolean;
  basePricePaisa: number;
  priceOverridePaisa: number | null;
  stockQty: number;
  isAvailable: boolean;
}

export interface Summary {
  date: string;
  totals: { orders: number; salesPaisa: number; cancelled: number };
  salesByBranch: { branchId: number; branchName: string; orders: number; salesPaisa: number }[];
  ordersByStatus: Partial<Record<OrderStatus, number>>;
  cancelledOrders: {
    id: number;
    orderNo: string;
    cancelledReason: string | null;
    totalPaisa: number;
    branch: { name: string };
  }[];
  bestSellers: { productId: number; name: string; qty: number; salesPaisa: number }[];
}

export interface AdminProduct {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  isActive: boolean;
  isMadeToOrder: boolean;
  leadTimeMinutes: number;
  category: { id: number; name: string; isActive: boolean };
  variants: { id: number; label: string; pricePaisa: number; isActive: boolean }[];
}

export interface AdminBranch {
  id: number;
  name: string;
  address: string;
  phone: string | null;
  opensAt: string | null;
  closesAt: string | null;
  isActive: boolean;
  deliveryZones: (DeliveryZone & { isActive: boolean })[];
}

export interface AuditEntry {
  id: number;
  actorId: number | null;
  actorRole: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  before: unknown;
  after: unknown;
  ip: string | null;
  at: string;
}

export interface StaffMember {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  role: Role;
  isActive: boolean;
  createdAt: string;
  branch: { id: number; name: string } | null;
}
