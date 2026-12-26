export const Share = {
  share: async (..._args: unknown[]) => {
    throw new Error("المشاركة من التطبيق متاحة في تطبيق الجوال فقط");
  },
};
