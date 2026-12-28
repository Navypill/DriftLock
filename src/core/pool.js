export function createPool(createItem, resetItem = () => {}, capacity = 0) {
  const available = [];
  const active = [];

  for (let i = 0; i < capacity; i += 1) {
    const item = createItem();
    resetItem(item);
    available.push(item);
  }

  return {
    acquire() {
      const item = available.length > 0 ? available.pop() : (capacity > 0 ? null : createItem());
      if (item === null) return null;
      active.push(item);
      return item;
    },
    release(item) {
      const index = active.indexOf(item);
      if (index === -1) return false;
      const lastIndex = active.length - 1;
      if (index !== lastIndex) active[index] = active[lastIndex];
      active.pop();
      resetItem(item);
      available.push(item);
      return true;
    },
    releaseAll() {
      for (let i = active.length - 1; i >= 0; i -= 1) {
        const item = active[i];
        resetItem(item);
        available.push(item);
      }
      active.length = 0;
    },
    forEachActive(callback) {
      for (let i = active.length - 1; i >= 0; i -= 1) {
        callback(active[i]);
      }
    },
    get activeCount() {
      return active.length;
    },
  };
}
