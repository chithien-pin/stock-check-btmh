import { getApiConfig } from '@/store/settingsStore';

import { createSheetsApi } from './sheetsApi';

/** Instance dùng chung, luôn đọc cấu hình mới nhất từ Cài đặt / .env. */
export const sheetsApi = createSheetsApi({ getConfig: getApiConfig });
