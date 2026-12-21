var VideoService=Function.extend(Object, function () {
	var _=this(VideoService);
	VideoService=_[VideoService];

	function VideoService() {
		_['base'].apply(this, arguments);
	}

	VideoService.ModelDisplayName='Omni 1.2 Flash';

	_['protected'].ResolveImageId=async function (image) {
		if (image instanceof Media.Image) {
			image={...image.toJSON(), base64:await image.ToBase64()};
		}
		if (null!=image.mediaId) {
			return image.mediaId;
		}
		let upload=await Flow.upload({base64: image.base64, mimeType: image.mimeType, name: image.title??'Video reference image'});
		if (String.IsNullOrEmpty(upload?.mediaId)) {
			(ThrowHelper.Throw).call(Debugger.Default, 'Flow did not return an image mediaId.');
		}
		return upload.mediaId;
	};

	_['public'].Generate=async function (options, currentImage) {
		let {prompt, firstFrameImage, referenceImages, sourceVideoMediaId, aspectRatio, durationSeconds, resolution}=options;
		if ((true===options.useCurrentImageAsFirstFrame)||(true===options.useCurrentImageAsReference)) {
			if (false===(currentImage instanceof Media.Image)) {
				(ThrowHelper.Throw).call(Debugger.Default, 'No current image is available.');
			}
		}
		if (true===options.useCurrentImageAsFirstFrame) {
			if (false===String.IsNullOrEmpty(options.firstFrameImageMediaId)) {
				(ThrowHelper.Throw).call(Debugger.Default, 'Choose one first-frame image.');
			}
		}
		if (true===options.useCurrentImageAsFirstFrame) {
			firstFrameImage=currentImage;
		}
		else if (false===String.IsNullOrEmpty(options.firstFrameImageMediaId)) {
			firstFrameImage={mediaId:options.firstFrameImageMediaId};
		}
		if (true===options.useCurrentImageAsReference) {
			referenceImages=[currentImage, ...(options.referenceImageMediaIds??[]).map((mediaId) => ({mediaId}))];
		}
		else if (null!=options.referenceImageMediaIds) {
			referenceImages=options.referenceImageMediaIds.map((mediaId) => ({mediaId}));
		}
		if (null!=firstFrameImage) {
			if (0<referenceImages?.length) {
				(ThrowHelper.Throw).call(Debugger.Default, 'A first frame and reference images cannot be used together.');
			}
		}
		if (null!=firstFrameImage) {
			if (false===String.IsNullOrEmpty(sourceVideoMediaId)) {
				(ThrowHelper.Throw).call(Debugger.Default, 'A first frame and source video cannot be used together.');
			}
		}

		let firstFrameImageMediaId=null!=firstFrameImage?await _(this).ResolveImageId(firstFrameImage):undefined;
		let referenceImageMediaIds=0<(referenceImages?.length??0)?await Promise.all(referenceImages.map((image) => _(this).ResolveImageId(image))):undefined;
		let result=await Flow.generate.video({
			prompt
			, modelDisplayName: VideoService.ModelDisplayName
			, aspectRatio
			, durationSeconds
			, resolution
			, ...(undefined!==firstFrameImageMediaId?{firstFrameImageMediaId}:{})
			, ...(undefined!==referenceImageMediaIds?{referenceImageMediaIds}:{})
			, ...(null!=sourceVideoMediaId?{sourceVideoMediaId}:{})
		});
		if (String.IsNullOrEmpty(result?.mediaId)) {
			(ThrowHelper.Throw).call(Debugger.Default, 'Flow did not return a saved video mediaId.');
		}
		let content=result.base64!==undefined?result:await Flow.media.getBase64({mediaId: result.mediaId});
		if (String.IsNullOrEmpty(content?.base64)) {
			(ThrowHelper.Throw).call(Debugger.Default, 'Flow did not return the generated video content.');
		}
		let artifact=new Media.Video({
			id: `video_${Date.now()}_${Math.random().toString(36).slice(2)}`
			, mediaId: result.mediaId
			, mimeType: content.mimeType??result.mimeType
			, base64: content.base64
			, title: result.name??'Generated video'
			, durationSeconds
			, resolution
		});
		return artifact;
	};

	_['public'].Download=async function (video) {
		if (null==video) {
			return Promise.resolve();
		}
		if (video instanceof Media.Video) {
			video={...video.toJSON(), base64:await video.ToBase64()};
		}
		let extension=video.mimeType?.includes('webm')?'webm':video.mimeType?.includes('quicktime')?'mov':'mp4';
		return Flow.download({base64: video.base64, mimeType: video.mimeType??'video/mp4', filename: `generated_video_${Date.now()}.${extension}`});
	};

});
