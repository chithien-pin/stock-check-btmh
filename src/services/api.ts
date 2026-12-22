import { getApiConfig } from '@/store/settingsStore';

import { createSheetsApi } from './sheetsApi';

/** Instance dùng chung, đọc URL và token từ biến môi trường lúc build. */
export const sheetsApi = createSheetsApi({ getConfig: getApiConfig });
