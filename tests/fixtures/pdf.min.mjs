// Yapay iki sayfa. Gerçek öğrenci sorusu veya PDF kütüphanesi gerekmez.
export const GlobalWorkerOptions = {};
export const getDocument = () => ({ promise: Promise.resolve({
  numPages: 2,
  getMetadata: async () => ({info:{Title:"Deneme"}}),
  destroy: async () => {},
  getPage: async n => ({
    getViewport: ({scale}) => ({width: 600*scale, height: 800*scale, scale}),
    render: ({canvasContext:c,viewport:v}) => {
      c.fillStyle = n === 1 ? "#111111" : "#004080";
      c.fillRect(90*v.scale, 30*v.scale, 120*v.scale, 60*v.scale);
      return {promise:Promise.resolve()};
    },
    getTextContent: async () => ({items:[{str: n + ".", transform:[1,0,0,1,60,770],height:12,width:10}]}),
    cleanup: () => {}
  })
}) });
