export const roomImageUrls = room => {
    const images = Array.isArray(room?.images) ? room.images.filter(url => typeof url === 'string' && url) : [];
    return [...new Set(images.length ? images : room?.image ? [room.image] : [])];
};

export const roomImageEditPayload = (existing, selected, removed = {}) => {
    const files = [], order = [];
    for (let slot = 1; slot <= 4; slot++) {
        if (selected[slot]) {
            order.push({ upload: files.length });
            files.push(selected[slot]);
        } else if (!removed[slot] && existing[slot - 1]) order.push({ url: existing[slot - 1] });
    }
    return { files, order };
};
