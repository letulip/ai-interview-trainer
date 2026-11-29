// Контент приложения: все content/**/*.json попадают в сборку как статические данные, индекс строит ядро.
// Личного слоя здесь нет и быть не может: он приходит только загрузкой файла (core/personal.ts).

import { buildContentIndex, contentFilesFromGlob } from './core/content';
import type { ContentIndex } from './core/content';

const glob = import.meta.glob('../content/**/*.json', { eager: true, import: 'default' });

/** Сырые файлы контента по путям относительно content/: 'catalog.json', 'modules/rag/questions.json'… */
export const contentFiles: Readonly<Record<string, unknown>> = contentFilesFromGlob(glob, '../content/');

export const content: ContentIndex = buildContentIndex(contentFiles);
