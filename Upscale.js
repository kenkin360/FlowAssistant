var Upscale=Function.extend(Object, function () {
	var _=this(Upscale);
	Upscale=_[Upscale];

	function Upscale() {
		(_['base']).apply(this, arguments);
	}

	_['private'].LoadWebSRAsync=async function () {
		let existing=((Resource.Module).Default).GetInstance('WebSR');
		if (undefined!==existing) {
			if (true===existing.IsLoaded()) {
				return existing;
			}
		}
		return await (Resource.Module).CreateAsync('WebSR', 'https://esm.sh/gh/sb2702/websr/dist/websr.js?raw');
	};

	_['public'].InitializeAsync=async function () {
		let $this=_(this);
		let weightsUrl='https://esm.sh/gh/sb2702/websr@v0.1.0/weights/realesrgan/x4v3.bin?raw';
		try {
			let [websrResource, webglModule, weightsResource]=await Promise.all([
				$this.LoadWebSRAsync()
				, import('https://esm.sh/@websr/webgl@0.1.0?standalone')
				, (Resource.Binary).CreateAsync('realesrgan/x4v3', weightsUrl)
			]);
			$this.m_websrResource=websrResource;
			$this.m_webgl=webglModule.default;
			$this.m_weightsResource=weightsResource;
		}
		catch (error) {
			this.Dispose();
			throw error;
		}
	};

	_['public'].Dispose=function () {
		let $this=_(this);
		if (null!==$this.m_weightsResource) {
			($this.m_weightsResource).Dispose();
			$this.m_weightsResource=null;
		}
		$this.m_websrResource=null;
		$this.m_webgl=null;
	};

	_['public'].Run=async function (args, context) {
		let image=null;
		if ('undefined'!==typeof context) {
			if (null!==context) {
				image=context.image;
			}
		}
		if (('undefined'===typeof image)||(null===image)) {
			throw new Error('Load an image first.');
		}
		let width=undefined;
		let height=undefined;
		if ('undefined'!==typeof args) {
			if (null!==args) {
				width=args.width;
				height=args.height;
			}
		}
		let hasSize=('undefined'!==typeof width)||('undefined'!==typeof height);
		if (hasSize) {
			if ((false===Number.isSafeInteger(width))||(width<1)||(false===Number.isSafeInteger(height))||(height<1)) {
				throw new Error('Provide positive integer width and height in pixels.');
			}
		}
		let $this=_(this);
		let WebSR=($this.m_websrResource).GetValue();
		let WebSRWebGL=$this.m_webgl;
		let buffer=($this.m_weightsResource).GetValue();
		let source=new Image();
		source.src='data:'+image.mimeType+';base64,'+image.base64;
		await source.decode();
		let canvas=document.createElement('canvas');
		let upscaler=null;
		let webgl=false;
		let gpu=null;
		try {
			gpu=await WebSR.initWebGPU();
		}
		catch (error) {
			gpu=null;
		}
		if ((null===gpu)||('undefined'===typeof gpu)||(false===gpu)) {
			let gl=WebSRWebGL.initWebGL(canvas);
			if ((null===gl)||('undefined'===typeof gl)||(false===WebSRWebGL.supportsNetwork('realesrgan/x4v3', gl))) {
				throw new Error('Real-ESRGAN requires WebGPU or a capable WebGL2 device.');
			}
			webgl=true;
			upscaler=new WebSRWebGL({
				network_name: 'realesrgan/x4v3'
				, weights: WebSRWebGL.parseBinaryWeights(buffer)
				, gl: gl
				, canvas: canvas
			});
		}
		else {
			upscaler=new WebSR({
				network_name: 'realesrgan/x4v3'
				, weights: WebSR.parseBinaryWeights(buffer)
				, gpu: gpu
				, canvas: canvas
			});
		}
		try {
			await upscaler.render(source);
			let output=document.createElement('canvas');
			output.width=canvas.width;
			output.height=canvas.height;
			let ctx=output.getContext('2d');
			if (null===ctx) {
				throw new Error('Output canvas is unavailable.');
			}
			if (webgl) {
				let pixels=upscaler.readPixels();
				let result=ctx.createImageData(output.width, output.height);
				let row=output.width*4;
				for (let y=0; y<output.height; y++) {
					(result.data).set(pixels.subarray(y*row, (y+1)*row), (output.height-1-y)*row);
				}
				ctx.putImageData(result, 0, 0);
			}
			else {
				ctx.drawImage(canvas, 0, 0);
			}
			if (hasSize) {
				if ((width!==output.width)||(height!==output.height)) {
					let fitted=document.createElement('canvas');
					fitted.width=width;
					fitted.height=height;
					let surface=fitted.getContext('2d');
					if (null===surface) {
						throw new Error('Target canvas is unavailable.');
					}
					let scale=Math.min(width/output.width, height/output.height);
					let drawWidth=output.width*scale;
					let drawHeight=output.height*scale;
					surface.imageSmoothingQuality='high';
					surface.drawImage(output, (width-drawWidth)/2, (height-drawHeight)/2, drawWidth, drawHeight);
					output=fitted;
				}
			}
			return {
				message: 'Upscaled to '+output.width+' × '+output.height+' with Real-ESRGAN.'
				, image: {
					base64: ((output.toDataURL('image/png')).split(','))[1]
					, mimeType: 'image/png'
					, title: image.title+' · '+output.width+'×'+output.height
				}
			};
		}
		finally {
			upscaler.destroy();
		}
	};

	_['private'].m_websrResource=null;
	_['private'].m_weightsResource=null;
	_['private'].m_webgl=null;
	Upscale.Default=new Upscale();
	Upscale.InitializeAsync=((Upscale.Default).InitializeAsync).bind(Upscale.Default);
	Upscale.Dispose=((Upscale.Default).Dispose).bind(Upscale.Default);
	Upscale.Run=((Upscale.Default).Run).bind(Upscale.Default);
	(Upscale.Run).Description='Upscale the current image with Real-ESRGAN. Optional integer pixel arguments: width and height together for exact output dimensions. The full image is fitted without distortion; a differing aspect ratio leaves transparent margins.';
});
