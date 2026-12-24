// Return code -> message the user sees (Table 3.1 of the Milestone 3 description).
// Each action names the problem in the user's words and says how to fix it.
// We never show a raw SQL error or a bare code.

const generic = {
  0: 'Done.',
  '-1': 'Some of the details are not valid. Check the form and try again.',
  '-2': 'This already exists. Choose a different value.',
  '-3': 'You are not allowed to do this.',
  '-4': 'This can’t be done in its current state. Refresh the page to see the latest status.',
  '-5': 'This business does not deliver to your active address. Change your active address or choose another business.',
  '-6': 'You can order at most 10 of one product. Lower the quantity.',
  '-7': 'The payment can’t be made with this method. Choose another payment method.',
  '-8': 'No rider is available in your zone right now. Try again in a few minutes.',
  '-9': 'There is nothing to process. Add items first.',
};

const M = {
  register: {
    0: (c) => `Your account is ready. Log in as ${c.username}.`,
    '-1': (c) => c.role === 'rider'
      ? 'Some details are missing or invalid. Fill in your names, username, password, email, vehicle, plate, license and zone. The phone must be 11 digits and your birth date can’t be in the future.'
      : 'Some details are missing or invalid. Fill in your first and last name, username, password and email. The phone must be 11 digits and your birth date can’t be in the future.',
    '-2': (c) => c.role === 'rider'
      ? 'That username, email, plate number or license number is already registered. Use different ones or log in instead.'
      : 'That username or email is already taken. Choose another one, or log in if this is your account.',
  },
  login: {
    0: () => 'Wrong username or password. Check both and try again.',
  },
  changePassword: {
    0: () => 'Your password was changed. Use the new one next time you log in.',
    '-1': () => 'The password wasn’t changed. Check that your current password is right, the two new passwords match, and the new one is different from the old one.',
  },
  createAdmin: {
    0: (c) => `${c.name} can now log in as ${c.username} (${c.role}).`,
    '-1': () => 'Check the admin’s details. Names, username, password and email are required, the phone must be 11 digits, and a Zone Admin needs a zone while a Super Admin must not have one.',
    '-2': () => 'That username or email is already used by another account. Choose another one.',
    '-3': () => 'Only a Super Admin can create admins.',
  },
  approve: {
    0: (c) => `${c.name} is now Active and visible to customers.`,
    '-1': () => 'This business no longer exists. Refresh the list.',
    '-3': () => 'This business is outside your zone. Only its Zone Admin or a Super Admin can approve it.',
    '-4': () => 'This business is no longer pending; another admin already handled it. Refresh the list.',
  },
  reject: {
    0: (c) => `${c.name} was rejected. The partner can fix the details and register it again.`,
    '-1': () => 'This business no longer exists. Refresh the list.',
    '-3': () => 'This business is outside your zone. Only its Zone Admin or a Super Admin can reject it.',
    '-4': () => 'This business is no longer pending; another admin already handled it. Refresh the list.',
  },
  suspend: {
    0: (c) => `${c.name} is suspended. Its products are hidden and its orders that weren’t picked up yet were cancelled and refunded.`,
    '-1': () => 'Write the reason for the suspension so the partner knows what to fix.',
    '-3': () => 'This business is outside your zone, so you can’t suspend it.',
    '-4': () => 'Only Active businesses can be suspended. Refresh the list to see its current status.',
  },
  reinstate: {
    0: (c) => `${c.name} is Active again. The partner can now reactivate its products.`,
    '-3': () => 'Only a Super Admin can reinstate a business.',
    '-4': () => 'Only suspended businesses can be reinstated. Refresh the list.',
  },
  createZone: {
    0: (c) => `The zone ${c.name} was created with a delivery fee of ${c.fee} EGP.`,
    '-1': () => 'Enter a zone name and a delivery fee of 0 or more.',
    '-2': (c) => `A zone called ${c.name} already exists. Choose another name.`,
    '-3': () => 'Only a Super Admin can create zones.',
  },
  zoneFee: {
    0: (c) => `The delivery fee of ${c.name} is now ${c.fee} EGP. New orders use the new fee.`,
    '-1': () => 'Enter a delivery fee of 0 or more.',
    '-3': () => 'Only a Super Admin can change delivery fees.',
  },
  assignZone: {
    0: (c) => `${c.name} now manages ${c.zone}.`,
    '-1': () => 'Pick a Zone Admin and a zone. Super Admins don’t belong to a zone.',
    '-3': () => 'Only a Super Admin can move admins between zones.',
  },
  issueVoucher: {
    0: (c) => `The voucher ${c.code} was issued to ${c.name}.`,
    '-1': () => 'Check the voucher. A percentage must be between 1 and 100, a fixed amount must be above 0, and the expiry date must be today or later.',
    '-2': () => 'This promo code already exists. Choose another code.',
    '-3': (c) => `${c.name || 'This customer'} is blacklisted, so they can’t receive vouchers. Lift the blacklist first.`,
  },
  blacklist: {
    0: (c) => `${c.name} is blacklisted. They can’t log in, their unused vouchers were removed and their open orders were refunded.`,
    '-1': () => 'Write the reason for the blacklist.',
    '-3': () => 'You can only blacklist customers who have an address in your zone.',
    '-4': (c) => `${c.name || 'This customer'} is already blacklisted.`,
  },
  lift: {
    '-1': () => 'This customer account no longer exists.',
    0: (c) => `${c.name} can log in and order again.`,
    '-3': (c) => `Only ${c.by || 'the admin who set it'} can lift this blacklist.`,
    '-4': () => 'This customer isn’t blacklisted anymore. Refresh the list.',
  },
  registerBusiness: {
    0: (c) => `${c.name} was sent for approval. You’ll see it here as Pending until an admin reviews it.`,
    '-1': () => 'Some details are missing or invalid. Name, zone, opening and closing hours and a delivery time above 0 are required. A restaurant needs a cuisine and a food category, a pharmacy needs its type, and the phone must be 11 digits.',
    '-2': () => 'You already have a business. You can register again only if it was rejected.',
    '-3': () => 'Only partners can register a business.',
  },
  updateBusiness: {
    0: () => 'Your business details were saved.',
    '-1': () => 'The phone number must be exactly 11 digits.',
    '-2': () => 'That phone number is already listed for your business.',
  },
  upsertProduct: {
    0: (c) => c.isNew ? `${c.name} was added to your catalog.` : `${c.name} was updated.`,
    '-1': () => 'Name, category and a price above 0 are required. If the product has a discount, the price must be at least double the discount; remove the discount first to go lower.',
    '-3': () => 'This product belongs to another business.',
    '-4': () => 'Your business is suspended, so you can’t add or edit products until an admin reinstates it.',
  },
  toggleProduct: {
    0: (c) => c.on ? `${c.name} is available again.` : `${c.name} is hidden from customers.`,
    '-1': () => 'This product no longer exists. Refresh the page.',
    '-4': () => 'Your business is suspended, so products can’t be reactivated until an admin reinstates it.',
  },
  promo: {
    0: (c) => Number(c.amount) > 0 ? `${c.name} now costs ${c.final} EGP (${c.amount} EGP off).` : `The discount on ${c.name} was removed.`,
    '-1': (c) => `The discount must be between 0 and 50% of the price (at most ${c.max} EGP). Enter a smaller amount.`,
  },
  availability: {
    0: (c) => c.on ? 'You’re available. New deliveries in your zone can be assigned to you.' : 'You’re offline. You won’t get new deliveries until you switch back.',
    '-1': () => 'Choose available or offline.',
    '-3': () => 'Only riders can change availability.',
  },
  pickup: {
    0: (c) => `Order #${c.order} from ${c.business} is picked up. Head to the customer.`,
    '-1': () => 'This delivery no longer exists. Refresh the page.',
    '-4': () => 'This delivery isn’t waiting for pickup anymore. Refresh the page.',
  },
  deliver: {
    0: (c) => `Order #${c.order} is delivered. Nice work.`,
    '-1': () => 'This delivery no longer exists. Refresh the page.',
    '-4': () => 'Mark this delivery as picked up before marking it delivered.',
  },
  addAddress: {
    '-2': () => 'You already saved this address in that zone.',
    0: (c) => `${c.name} was saved and is now your active address.`,
    '-1': () => 'Describe the address and choose its zone.',
    '-3': () => 'Only customers can save addresses.',
  },
  updateAddress: {
    '-2': () => 'You already have another address with that description in that zone.',
    0: () => 'The address was updated.',
    '-1': () => 'Describe the address and choose its zone.',
    '-3': () => 'This address belongs to another account.',
    '-4': () => 'This address has an order on the way, so it can’t be changed until that order is delivered.',
  },
  deleteAddress: {
    0: () => 'The address was deleted.',
    '-1': () => 'This address no longer exists. Refresh the page.',
    '-3': () => 'This address belongs to another account.',
    '-4': () => 'This address is used by a cart or a past order, so it can’t be deleted. You can edit it instead.',
  },
  changeActive: {
    '-1': () => 'This address no longer exists. Refresh the page.',
    0: (c) => `You’re now ordering to ${c.name}.`,
    '-3': () => 'Choose one of your own addresses.',
  },
  addCard: {
    0: (c) => `Card ending in ${c.last4} was saved.`,
    '-1': () => 'The card number must be 16 digits, the holder name is required and the card must not be expired.',
    '-2': () => 'You already saved this card.',
    '-3': () => 'Only customers can save cards.',
  },
  createCart: {
    0: (c) => `A new bag was started for ${c.address || 'your active address'}.`,
    '-1': () => 'Add an address and make it active before you start a bag.',
    '-2': () => 'You already have a bag for this address.',
    '-3': () => 'Your account is blacklisted, so you can’t start a bag. Contact support.',
  },
  addToCart: {
    '-3': () => 'Your account is blacklisted, so you can’t add items to your bag. Contact support.',
    0: (c) => `${c.qty} × ${c.name} added to your bag.`,
    '-1': () => 'Choose a quantity between 1 and 10.',
    '-4': () => 'This product isn’t available right now, or your bag belongs to another address. Refresh the page and try again.',
    '-5': () => 'This business does not deliver to your active address. Change your active address or choose another business.',
    '-6': (c) => `You can order at most 10 of one product${c.inCart ? ` and you already have ${c.inCart} in your bag` : ''}. Lower the quantity.`,
  },
  removeFromCart: {
    '-9': () => 'This item is no longer in your bag.',
    0: (c) => `${c.name || 'The item'} was removed from your bag.`,
    '-1': () => 'This item is no longer in your bag.',
    '-4': () => 'This bag can’t be edited anymore. Refresh the page.',
  },
  checkout: {
    0: (c) => c.total ? `Order placed. You paid ${c.total} EGP by ${c.method}. Track it below.` : `Order placed, paid by ${c.method}. Track it below.`,
    '-1': () => 'Choose a payment method. If you picked a voucher, make sure it hasn’t expired.',
    '-3': () => 'Your account is blacklisted, so you can’t check out. Contact support.',
    '-4': () => 'Some items can’t be ordered right now: a product was deactivated or a business is closed. Remove those items or try again during opening hours.',
    '-5': () => 'Some items come from a business outside your active address’s zone. Remove them or change your active address.',
    '-6': () => 'You can order at most 10 of one product. Lower the quantity.',
    '-7': (c) => c.method === 'Card'
      ? 'Choose a saved card that hasn’t expired, or pay by Cash or Wallet.'
      : 'Your wallet balance is not enough. Choose Cash or Card.',
    '-8': () => 'No rider is available in your zone right now. Try again in a few minutes.',
    '-9': () => 'Your bag is empty. Add products before checking out.',
  },
  cancelOrder: {
    0: (c) => c.refund > 0
      ? `Order #${c.order} was cancelled. ${c.refund} EGP ${c.cash ? 'won’t be collected (cash order)' : 'was refunded to your wallet'}.`
      : `Order #${c.order} was cancelled.`,
    '-1': () => 'This order no longer exists.',
    '-4': () => 'This order can’t be cancelled because part of it was already picked up or it was cancelled before.',
  },
  reorder: {
    0: () => 'The available items of that order are in a fresh bag. Review it and check out.',
    '-1': () => 'This order no longer exists.',
    '-2': () => 'You already have a bag for that address. Check it out or empty it first.',
    '-3': () => 'Your account can’t reorder right now, or that address isn’t yours.',
    '-5': (c) => `That address is in a different zone from the original order. Pick an address in ${c.zone || 'the same zone'}.`,
    '-9': () => 'None of the products from this order are available anymore.',
  },
  feedback: {
    0: (c) => `Thanks — your review of ${c.business} was posted.`,
    '-1': () => 'Give a rating from 1 to 5 and write a short headline.',
    '-2': () => 'You already reviewed this part of the order.',
    '-4': () => 'You can review a business once its part of the order is delivered.',
  },
  rateRider: {
    0: (c) => `You rated ${c.rider || 'your rider'} ${c.rating} star${c.rating == 1 ? '' : 's'}.`,
    '-1': () => 'Pick a rating from 1 to 5.',
    '-2': () => 'You already rated the rider for this delivery.',
    '-4': () => 'You can rate the rider once the delivery is complete.',
  },
  toggleFavorite: {
    0: (c) => c.added ? `${c.name} was added to your favorites.` : `${c.name} was removed from your favorites.`,
    '-1': () => 'This item no longer exists.',
    '-3': () => 'Only customers can save favorites.',
  },
};

function message(action, code, ctx = {}) {
  const key = String(code);
  const set = M[action] || {};
  const fn = set[key] || set[code];
  const text = fn ? fn(ctx) : (generic[key] || 'Something went wrong. Try again.');
  return { type: Number(code) === 0 ? 'success' : 'error', text, code: Number(code) };
}

module.exports = { message };
