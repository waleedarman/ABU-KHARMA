import('../src/pages/Admin/AdminLayout.jsx')
  .then(() => console.log('AdminLayout import OK'))
  .catch((e) => {
    console.error('AdminLayout import FAIL', e)
    process.exit(1)
  })
