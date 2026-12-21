var ImageService=Function.extend(Object, function () {
	var _=this(ImageService);
	ImageService=_[ImageService];

	function ImageService(readDimensions) {
		_['base'].apply(this, arguments);
		_(this).m_readDimensions=readDimensions;
	}

	ImageService.ModelDisplayName='🍌 Nano Banana 2.1';

	_['public'].GetRequestImages=async function (attachment) {
		if (false===(attachment instanceof Media.Image)) {
			return [];
		}
		return [{base64: await attachment.ToBase64(), mimeType: attachment.MimeType}];
	};

	_['public'].GetRequestOptions=async function (attachment) {
		let images=await this.GetRequestImages(attachment);
		return 0<images.length?{images}:null;
	};

	_['public'].GetAttachment=function (value) {
		if ((value instanceof Media.Image)||(value instanceof Media.Video)) {
			return value;
		}
		let media=value?.artifact;
		if ((media instanceof Media.Image)||(media instanceof Media.Video)) {
			return media;
		}
		media=value?.image;
		return ((media instanceof Media.Image)||(media instanceof Media.Video))?media:null;
	};

	_['public'].CompleteInvocation=async function (value, input, methodName) {
		let member=value?.artifact!=null?'artifact':value?.image!=null?'image':null;
		let output=null!=member?value[member]:value;
		if (null!=output) {
			if (false===(output instanceof Media)) {
				if (false===String.IsNullOrEmpty(output.mediaId)) {
					if (false===String.IsNullOrEmpty(output.mimeType)) {
						if (null==output.data) {
							if (String.IsNullOrEmpty(output.base64)) {
								let content=await Flow.media.getBase64({mediaId: output.mediaId});
								output={...output, ...content, mediaId: output.mediaId};
							}
						}
					}
				}
			}
		}
		let hasContent=(false===String.IsNullOrEmpty(output?.base64))||(null!=output?.data);
		if ((output instanceof Media)||((false===String.IsNullOrEmpty(output?.mimeType))?hasContent:false)) {
			if (false===(output instanceof Media)) {
				if ((false===/^image\//.test(output.mimeType))||(String.IsNullOrEmpty(output.base64))) {
					output=Media.From(output);
				}
				else {
					output=await this.ReadImageOutput(output, input?.image, methodName);
				}
			}
			if (null!=output) {
				if (null!=member) {
					value[member]=output;
					return value;
				}
				return output;
			}
		}
		return value;
	};

	_['protected'].GetDimensions=async function (image) {
		if (image?.width>0) {
			if (image.height>0) {
				return new Dimensions(image.width, image.height);
			}
		}
		return _(this).m_readDimensions(image);
	};

	_['protected'].GetAspectRatio=function (dimensions) {
		let a=dimensions.Width;
		let b=dimensions.Height;
		for (; 0!==b; ) {
			[a, b]=[b, a%b];
		}
		return `${dimensions.Width/a}:${dimensions.Height/a}`;
	};

	_['public'].ReadImageOutput=async function (value, image, methodName) {
		let output=value?.image!==undefined?value.image:value;
		if ((String.IsNullOrEmpty(output?.base64))||(false===/^image\//.test(output.mimeType))) {
			return null;
		}
		let dimensions=await _(this).GetDimensions(output);
		let original=image??null;
		return new Media.Image({
			id: `local_${Date.now()}_${Math.random().toString(36).slice(2)}`
			, base64: output.base64, mimeType: output.mimeType, mediaId: undefined
			, width: dimensions.Width, height: dimensions.Height
			, title: output.title??`${original?.title??'Image'} · ${methodName}`
		});
	};

	_['protected'].GetContent=async function (media) {
		if (false===String.IsNullOrEmpty(media?.base64)) {
			if (false===String.IsNullOrEmpty(media.mimeType)) {
				return media;
			}
		}
		if (String.IsNullOrEmpty(media?.mediaId)) {
			(ThrowHelper.Throw).call(Debugger.Default, 'The image has neither content nor a mediaId.');
		}
		let content=await Flow.media.getBase64({mediaId: media.mediaId});
		if (String.IsNullOrEmpty(content?.base64)) {
			(ThrowHelper.Throw).call(Debugger.Default, 'Flow did not return the selected image content.');
		}
		let mimeType=content.mimeType??media.mimeType;
		if (String.IsNullOrEmpty(mimeType)) {
			(ThrowHelper.Throw).call(Debugger.Default, 'Flow did not return the selected image MIME type.');
		}
		return {...media, ...content, mimeType};
	};

	_['public'].Select=async function () {
		let selected=await Flow.media.select({filter: 'image'});
		if (null==selected) {
			return null;
		}
		selected=await _(this).GetContent(selected);
		let dimensions=await _(this).GetDimensions(selected);
		return new Media.Image({
			id: `img_${Date.now()}`
			, base64: selected.base64
			, mimeType: selected.mimeType
			, mediaId: selected.mediaId
			, width: dimensions.Width, height: dimensions.Height
			, title: selected.name??'Imported image'
		});
	};

	_['public'].Capture=async function () {
		let photo=await Flow.camera.capture({facingMode: 'user'});
		if (null==photo) {
			return null;
		}
		let dimensions=await _(this).GetDimensions(photo);
		let upload=await Flow.upload({
			base64: photo.base64
			, mimeType: 'image/png'
			, name: `Camera Capture ${new Date().toLocaleTimeString()}`
		});
		return new Media.Image({
			id: `cam_${Date.now()}`
			, base64: photo.base64
			, mimeType: photo.mimeType??'image/png'
			, mediaId: upload.mediaId
			, width: dimensions.Width, height: dimensions.Height
			, title: 'Camera capture'
		});
	};

	_['public'].Generate=async function (options, selected, version) {
		let request=options instanceof ImageGenerationRequest?options:new ImageGenerationRequest(options?.prompt, options?.aspectRatio, options?.useCurrentImage);
		let image=true===request.UseCurrentImage?{...selected.toJSON(), base64:await selected.ToBase64()}:null;
		let mediaId=image?.mediaId;
		let aspectRatio=((request.AspectRatio==null)||('original'===request.AspectRatio))?(null!=image?_(this).GetAspectRatio(await _(this).GetDimensions(image)):undefined):request.AspectRatio;
		if (null!=image) {
			if (String.IsNullOrEmpty(mediaId)) {
				let upload=await Flow.upload({base64: image.base64, mimeType: image.mimeType, name: image.title});
				mediaId=upload.mediaId;
			}
		}
		let result=await Flow.generate.image({
			prompt: request.Prompt
			, referenceImageMediaIds: null!=mediaId?[mediaId]:undefined
			, aspectRatio
			, modelDisplayName: ImageService.ModelDisplayName
		});
		result=await _(this).GetContent(result);
		let dimensions=await _(this).GetDimensions(result);
		return new Media.Image({
				id: `ver_${Date.now()}`
				, base64: result.base64
				, mimeType: result.mimeType
				, mediaId: result.mediaId
				, width: dimensions.Width, height: dimensions.Height
				, title: null!=version?`Modified version #${version}`:'Generated image'
			});
	};

	_['public'].Download=async function (image) {
		if (null==image) {
			return Promise.resolve();
		}
		if (image instanceof Media.Image) {
			image={...image.toJSON(), base64:await image.ToBase64()};
		}
		return Flow.download({
			base64: image.base64
			, mimeType: image.mimeType??'image/png'
			, filename: `revised_concept_${Date.now()}.${((image.mimeType.includes('jpeg'))||(image.mimeType.includes('jpg')))?'jpg':'png'}`
		});
	};

	_['protected'].m_readDimensions=null;
});

