// What the product expects. Change this file to check a different kind of import.
(function (root) {
  root.SCHEMA = [
    { id: 'item_code', name: 'Item code', type: 'code', required: true, unique: true, also: ['asset', 'asset number', 'asset id', 'code', 'sku', 'tag', 'item number', 'item id'] },
    { id: 'item_name', name: 'Item name', type: 'text', required: true, also: ['description', 'name', 'item', 'equipment', 'product'] },
    { id: 'category', name: 'Category', type: 'text', also: ['type', 'class', 'group', 'department'] },
    { id: 'serial_number', name: 'Serial number', type: 'text', also: ['s n', 'sn', 'serial', 'serial no'] },
    { id: 'location', name: 'Location', type: 'text', also: ['site', 'room', 'site room', 'building', 'where'] },
    { id: 'quantity', name: 'Quantity', type: 'whole', required: true, also: ['qty', 'count', 'units', 'on hand'] },
    { id: 'unit_cost', name: 'Unit cost', type: 'money', also: ['cost', 'price', 'cost usd', 'value', 'amount'] },
    { id: 'purchase_date', name: 'Purchase date', type: 'date', also: ['date purchased', 'purchased', 'bought', 'acquired', 'date'] },
    { id: 'status', name: 'Status', type: 'choice', required: true, also: ['condition', 'state', 'item status'],
      choices: {
        'In use': ['in use', 'active', 'in service', 'deployed'],
        'In storage': ['in storage', 'stored', 'storage', 'spare'],
        'In repair': ['in repair', 'being repaired', 'repair', 'broken'],
        Retired: ['retired', 'disposed', 'scrapped', 'inactive'],
      } },
    { id: 'contact_email', name: 'Contact email', type: 'email', also: ['email', 'owner email', 'owner', 'contact', 'e mail'] },
  ];
  if (typeof module !== 'undefined') module.exports = root.SCHEMA;
})(typeof window !== 'undefined' ? window : globalThis);
