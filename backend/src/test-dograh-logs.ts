import axios from 'axios';
import { ENV } from './config/env';

async function checkDograhLogs() {
  const dograhAgentId = '13'; // آیدی واقعی دستیار شما
  
  try {
    console.log(`🔄 در حال دریافت آخرین مکالمه برای دستیار ${dograhAgentId} از دگراه...`);
    
    const client = axios.create({
      baseURL: ENV.DOGRAH_API_URL,
      headers: { 'X-API-Key': ENV.DOGRAH_API_KEY }
    });

    const res = await client.get(`/api/v1/workflow/${dograhAgentId}/runs`, {
      params: { limit: 1, sort_order: 'desc' }
    });

    const runs = res.data?.runs || res.data?.items || res.data?.data || (Array.isArray(res.data) ? res.data : []);
    
    if (runs.length > 0) {
      console.log('✅ ساختار خام و واقعی دگراه کشف شد:');
      console.log('------------------------------------------------------');
      console.log(JSON.stringify(runs[0], null, 2));
      console.log('------------------------------------------------------');
    } else {
      console.log('⚠️ هیچ مکالمه‌ای برای این دستیار در دگراه ثبت نشده است.');
    }
  } catch (error: any) {
    console.error('❌ خطا در ارتباط با دگراه:', error.response?.data || error.message);
  } finally {
    process.exit(0);
  }
}

checkDograhLogs();
