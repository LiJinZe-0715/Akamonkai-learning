/** 正确率到这条线，赤牛就出来点头。只是鼓励，不参与判分，也不写进学习记录。 */
const passPercent = 60;

export const passed = (correct: number, total: number) => total > 0 && correct * 100 >= total * passPercent;
