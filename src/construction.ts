/** يظهر شريط «الموقع تحت الإنشاء» في المتصفح فقط، ما دام الإعداد underConstruction مفعّلًا في store-settings.json. */
export const underConstruction = (flag: unknown, native: boolean) => flag === true && !native;
